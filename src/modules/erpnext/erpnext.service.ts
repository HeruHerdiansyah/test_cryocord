import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { CreateInvoicePayload } from './interfaces/erpnext-invoice.interface';

@Injectable()
export class ErpNextService {
  private readonly logger = new Logger(ErpNextService.name);
  private readonly httpClient: AxiosInstance;
  private readonly company: string;
  private readonly defaultItemCode: string;
  private readonly customerGroup: string;
  private readonly territory: string;

  constructor(private readonly configService: ConfigService) {
    const baseUrl = this.configService.get<string>('config.erpnext.baseUrl');
    const apiKey = this.configService.get<string>('config.erpnext.apiKey');
    const apiSecret = this.configService.get<string>(
      'config.erpnext.apiSecret',
    );
    this.company =
      this.configService.get<string>('config.erpnext.company') ||
      'CRM Demo Company';
    this.defaultItemCode =
      this.configService.get<string>('config.erpnext.defaultItemCode') ||
      'SERVICE-001';
    this.customerGroup =
      this.configService.get<string>('config.erpnext.customerGroup') ||
      'Individual';
    this.territory =
      this.configService.get<string>('config.erpnext.territory') ||
      'All Territories';

    this.httpClient = axios.create({
      baseURL: baseUrl,
      headers: {
        Authorization: `token ${apiKey}:${apiSecret}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    });
  }

  async ensureCustomer(customerName: string): Promise<void> {
    try {
      const response = await this.httpClient.get('/api/resource/Customer', {
        params: {
          filters: JSON.stringify([
            ['Customer', 'customer_name', '=', customerName],
          ]),
        },
      });

      if (response.data?.data?.length > 0) {
        this.logger.log(`Customer "${customerName}" already exists in ERPNext`);
        return;
      }
    } catch (error: any) {
      this.logger.warn(`Error checking customer: ${error.message}`);
    }

    try {
      await this.httpClient.post('/api/resource/Customer', {
        customer_name: customerName,
        customer_type: 'Individual',
        customer_group: this.customerGroup,
        territory: this.territory,
      });
      this.logger.log(`Customer "${customerName}" created in ERPNext`);
    } catch (error: any) {
      const msg = error?.response?.data?.exc || error.message;
      if (
        msg.includes('DuplicateEntryError') ||
        msg.includes('already exists')
      ) {
        this.logger.log(
          `Customer "${customerName}" already exists (duplicate)`,
        );
        return;
      }
      throw new Error(`Failed to create customer in ERPNext: ${msg}`);
    }
  }

  async createSalesInvoice(payload: CreateInvoicePayload): Promise<string> {
    const invoiceData = {
      customer: payload.customer_name,
      company: this.company,
      items: [
        {
          item_code: this.defaultItemCode,
          qty: 1,
          rate: payload.amount,
          description: payload.contract_title,
        },
      ],
      currency: payload.currency,
      custom_crm_contract_id: payload.contract_id,
    };

    try {
      const response = await this.httpClient.post(
        '/api/resource/Sales Invoice',
        invoiceData,
      );

      const invoiceName = response.data?.data?.name;
      if (!invoiceName) {
        throw new Error('ERPNext did not return invoice name');
      }

      this.logger.log(`Sales Invoice created in ERPNext: ${invoiceName}`);
      return invoiceName;
    } catch (error: any) {
      const errMsg =
        error?.response?.data?.message ||
        error?.response?.data?.exc ||
        error.message;
      throw new Error(`Failed to create Sales Invoice in ERPNext: ${errMsg}`);
    }
  }

  async getInvoiceByName(name: string): Promise<any> {
    try {
      const response = await this.httpClient.get(
        `/api/resource/Sales Invoice/${encodeURIComponent(name)}`,
      );
      return response.data?.data || null;
    } catch (error: any) {
      this.logger.warn(
        `Invoice ${name} not found in ERPNext: ${error.message}`,
      );
      return null;
    }
  }

  async findInvoiceByContractId(contractId: string): Promise<string | null> {
    try {
      const response = await this.httpClient.get(
        '/api/resource/Sales Invoice',
        {
          params: {
            filters: JSON.stringify([
              ['Sales Invoice', 'custom_crm_contract_id', '=', contractId],
            ]),
            fields: '["name"]',
          },
        },
      );
      if (response.data?.data?.length > 0) {
        return response.data.data[0].name;
      }
      return null;
    } catch (error: any) {
      this.logger.warn(
        `Error searching invoice by contract ${contractId}: ${error.message}`,
      );
      return null;
    }
  }
}

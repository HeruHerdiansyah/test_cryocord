export interface CreateInvoicePayload {
  customer_name: string;
  contract_title: string;
  amount: number;
  currency: string;
  contract_id: string;
}

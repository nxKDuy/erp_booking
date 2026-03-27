export interface ResourceType {
  id?: number;
  name: string;
  pricingStrategy: 'HOURLY' | 'DAILY';
  attributeSchema: any; // Cấu trúc JSONB định nghĩa các field
}

export interface Resource {
  id?: number;
  name: string;
  typeId: number;
  basePrice: number;
  attributes: any; // Dữ liệu của các field động
  status: string;
}
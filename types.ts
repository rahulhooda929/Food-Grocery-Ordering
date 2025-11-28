export interface Product {
  id: string;
  name: string;
  price: number;
  category: string;
  image: string;
  tags: string[];
}

export interface CartItem extends Product {
  quantity: number;
}

export interface Order {
  id: string;
  timestamp: string;
  items: CartItem[];
  total: number;
  status: 'placed' | 'processing' | 'delivered';
}

export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR',
}

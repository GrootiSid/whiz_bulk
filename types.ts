
export interface Contact {
  id: string;
  name: string;
  phone: string;
  customFields: Record<string, string>;
  status: 'pending' | 'sent' | 'failed';
  lastSentAt?: number;
}

export interface Campaign {
  id: string;
  name: string;
  description?: string;
  template: string;
  contacts: Contact[];
  createdAt: number;
  updatedAt: number;
  status: 'draft' | 'active' | 'completed';
}

export interface SavedTemplate {
  id: string;
  name: string;
  content: string;
}

export type ExtractionStatus = 'idle' | 'parsing' | 'success' | 'error';

export type AppView = 'dashboard' | 'campaign';

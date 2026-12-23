import { LotState } from '@prisma/client';

export type TraceImage = { url: string; thumbnailUrl: string | null };

export interface PublicTrace {
  code: string;
  state: LotState;
  startDate: string;
  quantity: number;
  reopenedAt: Date | null;
  source:
    | { kind: 'PRODUCT'; name: string; slug: string | null }
    | { kind: 'CUSTOM_ORDER'; name: string; categoryName: string };
  shop: { name: string; slug: string; story: string | null; avatar: TraceImage | null };
  steps: {
    stepDate: string;
    title: string;
    body: string;
    isEdited: boolean;
    images: TraceImage[];
  }[];
  corrections: { body: string; createdAt: Date }[];
}

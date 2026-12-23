// Aggregates the three industry content batches in display order.
import { industries as batchOne } from './industries-1.mjs';
import { industries as batchTwo } from './industries-2.mjs';
import { industries as batchThree } from './industries-3.mjs';

export const industries = [...batchOne, ...batchTwo, ...batchThree];

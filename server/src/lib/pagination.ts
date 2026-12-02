import { z } from "zod";

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type PageQuery = z.infer<typeof pageQuery>;

export const skipTake = ({ page, pageSize }: PageQuery) => ({ skip: (page - 1) * pageSize, take: pageSize });

export const paged = <T>(items: T[], total: number, { page, pageSize }: PageQuery) => ({
  items,
  page,
  pageSize,
  total,
  pages: Math.max(1, Math.ceil(total / pageSize)),
});

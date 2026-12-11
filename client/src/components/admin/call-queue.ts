import { orders } from "~/services/admin";

/** New web orders; past one page, the newest and the oldest are enough to find the next call. */
export async function waitingOrders() {
  const query = { status: "NOUVELLE", source: "WEB", pageSize: 100 };
  const first = await orders.list(query);
  return first.pages > 1 ? [...first.items, ...(await orders.list({ ...query, page: first.pages })).items] : first.items;
}

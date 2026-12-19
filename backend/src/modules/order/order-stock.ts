import { Prisma } from '@prisma/client';

/** Puts every held quantity of an order back on sale and records it on the lines. */
export async function restockOrder(tx: Prisma.TransactionClient, orderId: string) {
  const lines = await tx.orderLine.findMany({ where: { orderId } });
  for (const line of lines) {
    const back = line.quantity - line.restockedQty;
    if (back <= 0) continue;
    if (line.productId) {
      await tx.product.update({
        where: { id: line.productId },
        data: { availableQty: { increment: back } },
      });
    }
    await tx.orderLine.update({ where: { id: line.id }, data: { restockedQty: line.quantity } });
  }
}

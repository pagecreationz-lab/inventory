export const sharedInventory = 'shared'
export const adminInventory = 'admin'

export function inventoryScope(record) {
  return record?.inventoryScope === adminInventory ? adminInventory : sharedInventory
}

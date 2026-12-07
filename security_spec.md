# MYRN Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Customer name, phone, city, address, and location coordinates exist ONLY in `/orders/{orderId}`. Neither `get` nor `list` on `/orders` is ever permitted for non-admins.
2. **Non-PII Order Tracking**: Customers track orders via `/order_tracking/{orderCode}`, which contains zero PII and strictly disables `list` queries (`allow list: if false;`), permitting only direct `get` by exact `orderCode`.
3. **Order Integrity**: Any newly created order must start with `status == 'pending'`, server-validated timestamps (`createdAt == request.time`, `updatedAt == request.time`), strictly bounded string lengths, and `items.size() >= 1 && items.size() <= 10`.
4. **Atomicity**: `/order_tracking/{orderCode}` creation requires `existsAfter(/databases/$(database)/documents/orders/$(incoming().orderId))` so orphaned tracking documents cannot exist without a corresponding order.
5. **Admin RBAC**: Only verified Google-authenticated admin (`request.auth.token.email_verified == true` and email `royalhasony@gmail.com` or existing `/admins/{uid}`) may read/list/update/delete `/orders`, update/delete `/order_tracking`, or write `/products`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Signed-in user with `email: 'royalhasony@gmail.com'` and `email_verified: false` reading `/orders`.
2. **Non-Admin PII Read**: Regular authenticated user attempting `getDoc` on `/orders/order-1`.
3. **Non-Admin Order List Scraping**: Unauthenticated or non-admin user attempting `getDocs` on `/orders`.
4. **Tracking Enumeration Scrape**: Guest attempting `getDocs` on `/order_tracking`.
5. **Order Status Bypass on Create**: Guest creating an order with `status: 'completed'` instead of `'pending'`.
6. **Shadow Field Injection on Order**: Guest creating an order with an extra ghost field `{ isPaid: true }`.
7. **Timestamp Forgery on Create**: Guest creating an order with a client-supplied past/future `createdAt`.
8. **ID Poisoning**: Guest creating `/orders/` with a 500-character ID or invalid characters `../bad`.
9. **Resource Exhaustion (Unbounded Items Array)**: Guest creating an order with 25 items (`items.size() > 10`) or 50KB customerName.
10. **Orphaned Tracking Record**: Guest creating `/order_tracking/MYRN-999` without batch-creating the referenced `/orders/{orderId}`.
11. **Unauthorized Product Tampering**: Non-admin attempting to lower product price (`basePrice: 1`) in `/products/{productId}`.
12. **Self-Assigned Admin Escalation**: Regular user attempting `setDoc` on `/admins/{uid}` with `{ role: 'admin' }`.

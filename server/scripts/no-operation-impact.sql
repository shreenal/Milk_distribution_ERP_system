-- B10: one-off list for admin review before no-operation exclusions switch on.
-- Papers and clients that would change: no-operation sheets that still hold
-- non-zero orders or collections data.

-- 1. Papers with no-operation sheets that contain order lines.
SELECT op.id AS paper_id, op.order_date, op.sale_date, op.status,
       os.id AS sheet_id, os.group_name,
       count(osi.id) AS order_lines,
       sum(COALESCE(osi.ordered_qty, 0)) AS ordered_qty,
       sum(COALESCE(osi.delivered_qty, 0)) AS delivered_qty
FROM order_sheet os
JOIN order_paper op ON op.id = os.order_paper_id
JOIN order_sheet_items osi ON osi.order_sheet_id = os.id
WHERE os.no_operation = true
  AND (COALESCE(osi.ordered_qty, 0) > 0 OR COALESCE(osi.delivered_qty, 0) > 0)
GROUP BY op.id, op.order_date, op.sale_date, op.status, os.id, os.group_name
ORDER BY op.sale_date, os.id;

-- 2. Papers with no-operation sheets that contain collections.
SELECT op.id AS paper_id, op.order_date, op.sale_date, op.status,
       os.id AS sheet_id, os.group_name,
       count(cc.id) AS collection_rows,
       sum(cc.cash_collection + cc.office_cash_collection + cc.cheque_collection
           + cc.online_collection + cc.bank_deposit) AS collected
FROM order_sheet os
JOIN order_paper op ON op.id = os.order_paper_id
JOIN client_collection cc ON cc.order_sheet_id = os.id
WHERE os.no_operation = true
  AND (cc.cash_collection > 0 OR cc.office_cash_collection > 0
       OR cc.cheque_collection > 0 OR cc.online_collection > 0
       OR cc.bank_deposit > 0)
GROUP BY op.id, op.order_date, op.sale_date, op.status, os.id, os.group_name
ORDER BY op.sale_date, os.id;

-- 3. Clients whose statements would change (order lines or collections).
SELECT DISTINCT mc.id AS client_id, mc.code, mc.name
FROM master_client mc
JOIN order_sheet_items osi ON osi.client_id = mc.id
JOIN order_sheet os ON os.id = osi.order_sheet_id
WHERE os.no_operation = true
  AND (COALESCE(osi.ordered_qty, 0) > 0 OR COALESCE(osi.delivered_qty, 0) > 0)
UNION
SELECT DISTINCT mc.id AS client_id, mc.code, mc.name
FROM master_client mc
JOIN client_collection cc ON cc.client_id = mc.id
JOIN order_sheet os ON os.id = cc.order_sheet_id
WHERE os.no_operation = true
  AND (cc.cash_collection > 0 OR cc.office_cash_collection > 0
       OR cc.cheque_collection > 0 OR cc.online_collection > 0
       OR cc.bank_deposit > 0)
ORDER BY client_id;

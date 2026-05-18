#!/usr/bin/env python3
"""
Parse HBK_Stock_PowerBI_Ready.xlsx into JSON files for the backend.
Generates:
  - data/full_inventory.json      (33,718 articles)
  - data/stock_movements.json     (6,599 movements)
  - data/stock_entry_dates.json   (35,256 entries)
"""

import json
import os
import sys
from pathlib import Path

try:
    import openpyxl
except ImportError:
    print("Installing openpyxl...")
    os.system(f"{sys.executable} -m pip install openpyxl --quiet")
    import openpyxl


EXCEL_PATH = Path(__file__).resolve().parent.parent.parent / "HBK_Stock_PowerBI_Ready.xlsx"
DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def parse_inventory(wb):
    ws = wb["Inventaire"]
    items = []
    for i, row in enumerate(ws.iter_rows(min_row=2, values_only=True)):
        if not row or not row[1]:
            continue
        _, code, name, qty, date_inv = row[0], row[1], row[2], row[3], row[4]
        cat_code = str(code)[:3] if code else ""
        qty_val = int(qty) if qty is not None else 0
        status = "RUPTURE" if qty_val == 0 else ("CRITIQUE" if qty_val <= 3 else "OK")
        items.append({
            "code": str(code or "").strip(),
            "name": str(name or "").strip(),
            "qty": qty_val,
            "date": str(date_inv or "")[:10],
            "category": f"Cat.{cat_code}",
            "status": status,
        })
    return items


def parse_movements(wb):
    ws = wb["Stock_Mouvements"]
    movements = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not row or not row[1]:
            continue
        date_mv, code, desc, cat, sub_cat, price, mv_type, dept, dept_name, stock_phys, stock_val = (
            row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7], row[8], row[9], row[10]
        )
        movements.append({
            "date": str(date_mv or "")[:10],
            "code": str(code or "").strip(),
            "description": str(desc or "").strip(),
            "category": int(cat) if cat else 0,
            "subCategory": str(sub_cat or "").strip(),
            "unitPrice": float(price) if price else 0.0,
            "movementType": str(mv_type or "").strip(),
            "departmentCode": str(dept or "").strip(),
            "departmentName": str(dept_name or "").strip(),
            "physicalStock": int(stock_phys) if stock_phys is not None else 0,
            "stockValue": float(stock_val) if stock_val else 0.0,
        })
    return movements


def parse_entry_dates(wb):
    ws = wb["Date_Entree_Stock"]
    entries = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not row or not row[1]:
            continue
        _, code, desc, entry_date = row[0], row[1], row[2], row[3]
        entries.append({
            "code": str(code or "").strip(),
            "description": str(desc or "").strip(),
            "entryDate": str(entry_date or "")[:10],
        })
    return entries


def main():
    if not EXCEL_PATH.exists():
        print(f"Excel file not found: {EXCEL_PATH}")
        sys.exit(1)

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Loading {EXCEL_PATH}...")
    wb = openpyxl.load_workbook(str(EXCEL_PATH), read_only=True)

    print("Parsing Inventaire...")
    inventory = parse_inventory(wb)
    inv_path = DATA_DIR / "full_inventory.json"
    with open(inv_path, "w", encoding="utf-8") as f:
        json.dump(inventory, f, ensure_ascii=False)
    print(f"  -> {len(inventory)} articles -> {inv_path}")

    print("Parsing Stock_Mouvements...")
    movements = parse_movements(wb)
    mv_path = DATA_DIR / "stock_movements.json"
    with open(mv_path, "w", encoding="utf-8") as f:
        json.dump(movements, f, ensure_ascii=False)
    print(f"  -> {len(movements)} movements -> {mv_path}")

    print("Parsing Date_Entree_Stock...")
    entries = parse_entry_dates(wb)
    ent_path = DATA_DIR / "stock_entry_dates.json"
    with open(ent_path, "w", encoding="utf-8") as f:
        json.dump(entries, f, ensure_ascii=False)
    print(f"  -> {len(entries)} entries -> {ent_path}")

    wb.close()
    print("Done!")


if __name__ == "__main__":
    main()

"""Settlement maths (single source of truth, used by the API and the Excel import)."""
SECTIONS = ("A", "B", "C", "BANK", "ADV")
KEYS = ("total_a", "total_b", "profit", "profit_share", "other_c", "total_c", "banking_pending", "after_banking", "total_advance", "final_payout")

def settle(items, share=50):
    s = lambda k: round(sum(float(i["amt"]) for i in items if i["section"] == k), 2)
    a, b, other_c, bank, adv = s("A"), s("B"), s("C"), s("BANK"), s("ADV")
    profit = round(a - b, 2)                       # Total (A-B) Profit
    pshare = round(profit * float(share) / 100, 2)  # Profit 50% (share % is set per office)
    total_c = round(pshare + other_c, 2)            # Total C = profit share + other C items
    after = round(total_c - bank, 2)                # Total (C - banking pending)
    return {"share": float(share), "total_a": a, "total_b": b, "profit": profit, "profit_share": pshare, "other_c": other_c,
            "total_c": total_c, "banking_pending": bank, "after_banking": after, "total_advance": adv,
            "final_payout": round(after - adv, 2)}      # Final bill payout + office payout

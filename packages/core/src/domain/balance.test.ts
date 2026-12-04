import { describe, expect, it } from "vitest";
import { addMonths } from "../time";
import {
  balanceAt,
  balanceBefore,
  type CheckpointPoint,
  checkpointAdjustments,
  dailyClosingBalances,
  type MonthBalances,
  monthBalances,
  sortCheckpoints,
  type TxAggregate,
  txAggregateFromList,
} from "./balance";

const cp = (id: string, at: string, amount: number): CheckpointPoint => ({
  id,
  at,
  amount,
});
/** +income / −expense */
const tx = (occurredAt: string, net: number) => ({ occurredAt, net });
type Tx = ReturnType<typeof tx>;

const NOW = "2026-11-16T05:00:00.000Z"; // 16/11/2026 12:00 VN

// PRD-02 §2.1 real numbers (November 2026)
const NOV1 = "2026-11-01T00:00:00+07:00";
const real = {
  cps: [cp("c-nov", NOV1, 134_137_924)],
  txs: [
    tx("2026-10-20T10:00:00+07:00", -6_257_606), // before the checkpoint
    tx("2026-11-05T09:00:00+07:00", 13_083_000),
    tx("2026-11-10T12:00:00+07:00", -8_889_667),
  ],
};

const bal = (cps: CheckpointPoint[], txs: Tx[], t = NOW) =>
  balanceAt(cps, txAggregateFromList(txs), t).balance;

describe("balanceAt (PRD-02 §2.1)", () => {
  it("real data: current balance 138.331.257, from the 01/11 checkpoint", () => {
    expect(balanceAt(real.cps, txAggregateFromList(real.txs), NOW)).toEqual({
      balance: 138_331_257,
      checkpoint: real.cps[0],
    });
  });

  it("is null before the first checkpoint (case 8)", () => {
    expect(
      balanceAt(
        real.cps,
        txAggregateFromList(real.txs),
        "2026-10-31T23:59:59+07:00",
      ),
    ).toEqual({ balance: null, checkpoint: null });
    expect(bal([], real.txs)).toBeNull();
  });

  it("starts exactly at the checkpoint instant; balanceBefore excludes it", () => {
    expect(bal(real.cps, real.txs, NOV1)).toBe(134_137_924);
    expect(
      balanceBefore(real.cps, txAggregateFromList(real.txs), NOV1),
    ).toBeNull();
  });

  it("a transaction at exactly c.at is inside the checkpoint (case 4)", () => {
    expect(bal(real.cps, [tx(NOV1, -500), tx(NOW, -1)])).toBe(134_137_923);
    // same instant written with another offset
    expect(bal(real.cps, [tx("2026-10-31T17:00:00Z", -500)])).toBe(134_137_924);
  });

  it("transactions after the latest checkpoint move the balance (case 1)", () => {
    expect(bal(real.cps, [tx("2026-11-05T09:00:00+07:00", -1_000)])).toBe(
      134_136_924,
    );
    expect(bal(real.cps, [tx("2026-11-05T09:00:00+07:00", -3_000)])).toBe(
      134_134_924,
    );
    expect(bal(real.cps, [])).toBe(134_137_924);
  });

  it("transactions before the latest checkpoint do not (case 2)", () => {
    const cps = [cp("a", "2026-10-01T00:00:00+07:00", 100), ...real.cps];
    for (const net of [-50, -5_000_000]) {
      expect(bal(cps, [tx("2026-10-15T00:00:00+07:00", net)])).toBe(
        134_137_924,
      );
    }
  });

  it("moving a transaction across the checkpoint uses the new date (case 3)", () => {
    expect(bal(real.cps, [tx("2026-10-31T23:00:00+07:00", -700)])).toBe(
      134_137_924,
    );
    expect(bal(real.cps, [tx("2026-11-01T00:00:01+07:00", -700)])).toBe(
      134_137_224,
    );
  });

  it("deleting a checkpoint falls back to the previous one (case 9)", () => {
    const older = cp("old", "2026-10-01T00:00:00+07:00", 1_000);
    const txs = [tx("2026-10-20T00:00:00+07:00", -300)];
    expect(bal([older, ...real.cps], txs)).toBe(134_137_924);
    expect(bal([older], txs)).toBe(700);
    expect(bal([], txs)).toBeNull();
  });

  it("negative balances carry on", () => {
    const txs = [tx("2026-11-02T00:00:00+07:00", -1_500)];
    expect(bal([cp("x", NOV1, 1_000)], txs)).toBe(-500);
    expect(bal([cp("x", NOV1, -2_000)], txs)).toBe(-3_500);
  });

  it("returns the checkpoint it started from", () => {
    const later = cp("later", "2026-11-10T00:00:00+07:00", 5);
    const agg = txAggregateFromList([]);
    expect(balanceAt([...real.cps, later], agg, NOW).checkpoint).toBe(later);
    expect(
      balanceAt([...real.cps, later], agg, "2026-11-09T00:00:00+07:00")
        .checkpoint,
    ).toBe(real.cps[0]);
  });
});

describe("ordering and adjustments", () => {
  it("sortCheckpoints: by instant (mixed offsets), then id; input untouched", () => {
    const xs = [
      cp("b", "2026-11-01T00:00:00+07:00", 2),
      cp("a", "2026-10-31T17:00:00Z", 1), // same instant as b
      cp("z", "2026-10-01T00:00:00+07:00", 0),
    ];
    expect(sortCheckpoints(xs).map((c) => c.id)).toEqual(["z", "a", "b"]);
    expect(xs.map((c) => c.id)).toEqual(["b", "a", "z"]);
  });

  it("an unsorted list is rejected (no silent re-sort)", () => {
    const xs = [cp("b", NOV1, 2), cp("a", "2026-10-01T00:00:00+07:00", 1)];
    const agg = txAggregateFromList([]);
    expect(() => balanceAt(xs, agg, NOW)).toThrow(/sorted/);
    expect(() => monthBalances(xs, agg, "2026-11", NOW)).toThrow(/sorted/);
    expect(balanceAt(sortCheckpoints(xs), agg, NOW).balance).toBe(2);
  });

  it("two checkpoints at the same instant: the larger id wins, deterministically", () => {
    const xs = [cp("a", NOV1, 100), cp("b", NOV1, 200)];
    const agg = txAggregateFromList([]);
    expect(balanceAt(xs, agg, NOW).balance).toBe(200);
    expect(checkpointAdjustments(xs, agg)).toEqual(
      new Map([
        ["a", null],
        ["b", 100],
      ]),
    );
  });

  it("adjustment = amount − balance just before (tx at c.at included)", () => {
    const xs = [
      cp("1", NOV1, 1_000),
      cp("2", "2026-11-10T08:00:00+07:00", 900),
      cp("3", "2026-11-20T08:00:00+07:00", 2_000),
    ];
    const agg = txAggregateFromList([
      tx("2026-11-05T00:00:00+07:00", -200), // between 1 and 2
      tx("2026-11-10T08:00:00+07:00", 50), // exactly at 2 → before 2
      tx("2026-11-15T00:00:00+07:00", 300), // between 2 and 3
    ]);
    expect(checkpointAdjustments(xs, agg)).toEqual(
      new Map([
        ["1", null], // first checkpoint
        ["2", 900 - (1_000 - 200 + 50)],
        ["3", 2_000 - (900 + 300)],
      ]),
    );
  });

  it("with a range, only the checkpoints in [from, to) are computed (1 sum each)", () => {
    const xs = [
      cp("1", "2026-10-01T00:00:00+07:00", 1),
      cp("2", NOV1, 2), // = from: included
      cp("3", "2026-12-01T00:00:00+07:00", 3), // = to: excluded
    ];
    let calls = 0;
    const inner = txAggregateFromList([]);
    const agg: TxAggregate = {
      net: (r) => {
        calls += 1;
        return inner.net(r);
      },
    };
    expect(
      checkpointAdjustments(xs, agg, {
        from: NOV1,
        to: "2026-12-01T00:00:00+07:00",
      }),
    ).toEqual(new Map([["2", 1]]));
    expect(calls).toBe(1);
  });
});

/** income − expense of the month, as the transaction summary computes it. */
function monthFlow(txs: Tx[], month: string): number {
  const start = `${month}-01T00:00:00+07:00`;
  const end = `${addMonths(month, 1)}-01T00:00:00+07:00`;
  return (
    txAggregateFromList(txs).net({
      after: null,
      until: end,
      untilInclusive: false,
    }) -
    txAggregateFromList(txs).net({
      after: null,
      until: start,
      untilInclusive: false,
    })
  );
}

function expectInvariants(cps: CheckpointPoint[], txs: Tx[], months: string[]) {
  const agg = txAggregateFromList(txs);
  let prev: MonthBalances | null = null;
  for (const m of months) {
    const b = monthBalances(cps, agg, m, NOW);
    if (b.opening !== null) {
      expect(b.opening + monthFlow(txs, m) + b.adjustments, m).toBe(b.closing);
    }
    if (prev !== null) expect(b.opening, `${m} opening`).toBe(prev.closing);
    prev = b;
  }
}

describe("monthBalances", () => {
  const agg = txAggregateFromList(real.txs);

  it("real data: Nov opening null + startCheckpoint 01/11; Dec opens at Nov closing, projected", () => {
    expect(monthBalances(real.cps, agg, "2026-11", NOW)).toEqual({
      opening: null, // nothing counted before 01/11 00:00
      closing: 138_331_257,
      adjustments: 0, // the first checkpoint ever has no adjustment
      projected: false,
      startCheckpoint: { at: NOV1, amount: 134_137_924 },
    });
    expect(monthBalances(real.cps, agg, "2026-12", NOW)).toEqual({
      opening: 138_331_257,
      closing: 138_331_257,
      adjustments: 0,
      projected: true, // case 7
      startCheckpoint: null,
    });
  });

  it("before the first checkpoint: opening and closing are null (case 8)", () => {
    expect(monthBalances(real.cps, agg, "2026-10", NOW)).toEqual({
      opening: null,
      closing: null,
      adjustments: 0,
      projected: false,
      startCheckpoint: null,
    });
  });

  it("a checkpoint at 00:00 day 1 with history: opening = previous closing, its adjustment counted", () => {
    const cps = [
      cp("oct", "2026-10-10T00:00:00+07:00", 1_000),
      cp("nov", NOV1, 700),
    ];
    const txs = [
      tx("2026-10-20T00:00:00+07:00", -100),
      tx(NOV1, -50), // at the checkpoint: inside it, but a November expense
      tx("2026-11-03T00:00:00+07:00", 20),
    ];
    const nov = monthBalances(cps, txAggregateFromList(txs), "2026-11", NOW);
    expect(nov).toEqual({
      opening: 900,
      closing: 720,
      adjustments: 700 - (900 - 50), // −150
      projected: false,
      startCheckpoint: { at: NOV1, amount: 700 },
    });
    expectInvariants(cps, txs, ["2026-10", "2026-11", "2026-12"]);
  });

  it("first checkpoint inside the month: opening null, closing set", () => {
    const cps = [cp("mid", "2026-11-10T08:00:00+07:00", 1_000)];
    const txs = [
      tx("2026-11-05T00:00:00+07:00", -999), // before: absorbed
      tx("2026-11-12T00:00:00+07:00", -100),
    ];
    expect(
      monthBalances(cps, txAggregateFromList(txs), "2026-11", NOW),
    ).toEqual({
      opening: null,
      closing: 900,
      adjustments: 0,
      projected: false,
      startCheckpoint: null,
    });
  });

  it("several checkpoints in a month: one adjustment each (case 5)", () => {
    const cps = [
      cp("oct", "2026-10-15T00:00:00+07:00", 1_000),
      cp("n1", "2026-11-05T00:00:00+07:00", 1_100),
      cp("n2", "2026-11-20T00:00:00+07:00", 1_000),
    ];
    const txs = [
      tx("2026-10-20T00:00:00+07:00", -100), // Oct
      tx("2026-11-02T00:00:00+07:00", 50), // before n1
      tx("2026-11-10T00:00:00+07:00", -20), // before n2
      tx("2026-11-20T00:00:00+07:00", -3), // exactly at n2
      tx("2026-11-25T00:00:00+07:00", 7), // after n2
    ];
    // n1: 1100 − (900 + 50) = 150 ; n2: 1000 − (1100 − 20 − 3) = −77
    expect(
      monthBalances(cps, txAggregateFromList(txs), "2026-11", NOW),
    ).toMatchObject({ opening: 900, closing: 1_007, adjustments: 150 - 77 });
    expectInvariants(cps, txs, ["2026-10", "2026-11", "2026-12"]);
  });

  it("a month with no transactions: opening = closing = previous closing (case 6)", () => {
    const cps = [cp("c", "2026-08-10T00:00:00+07:00", 500)];
    const txs = [tx("2026-08-20T00:00:00+07:00", -100)];
    expect(
      monthBalances(cps, txAggregateFromList(txs), "2026-09", NOW),
    ).toEqual({
      opening: 400,
      closing: 400,
      adjustments: 0,
      projected: false,
      startCheckpoint: null,
    });
    expectInvariants(cps, txs, ["2026-08", "2026-09", "2026-10"]);
  });

  it("month boundaries are Vietnam time (case 10)", () => {
    const cps = [cp("c", "2026-10-01T00:00:00+07:00", 0)];
    // 31/10 17:00Z = 01/11 00:00 VN → November; 31/10 16:59:59Z → October
    const txs = [
      tx("2026-10-31T17:00:00Z", -10),
      tx("2026-10-31T16:59:59Z", -1),
    ];
    const a = txAggregateFromList(txs);
    expect(monthBalances(cps, a, "2026-10", NOW).closing).toBe(-1);
    expect(monthBalances(cps, a, "2026-11", NOW)).toMatchObject({
      opening: -1,
      closing: -11,
    });
    // a checkpoint at 31/10 17:00Z is November's startCheckpoint
    const atBoundary = [cp("b", "2026-10-31T17:00:00Z", 77)];
    expect(monthBalances(atBoundary, a, "2026-11", NOW)).toMatchObject({
      opening: null,
      closing: 77, // the −10 at 00:00 is inside the checkpoint (case 4)
      startCheckpoint: { at: "2026-10-31T17:00:00Z", amount: 77 },
    });
    expect(monthBalances(atBoundary, a, "2026-10", NOW).closing).toBeNull();
  });

  it("invariants hold on a random-ish chain (ties at checkpoints, day-1 checkpoints)", () => {
    const cps = sortCheckpoints([
      cp("a", "2026-01-15T10:00:00+07:00", 5_000),
      cp("b", "2026-03-01T00:00:00+07:00", 4_000),
      cp("c", "2026-03-01T00:00:00+07:00", 4_500), // same instant as b
      cp("d", "2026-03-18T12:30:00+07:00", -200),
      cp("e", "2026-05-01T00:00:00+07:00", 0),
    ]);
    const txs: Tx[] = [];
    for (let i = 0; i < 60; i++) {
      const day = String(1 + ((i * 7) % 28)).padStart(2, "0");
      const month = String(1 + (i % 6)).padStart(2, "0");
      txs.push(
        tx(
          `2026-${month}-${day}T00:00:00+07:00`,
          (i % 3 === 0 ? 1 : -1) * (i * 37 + 11),
        ),
      );
    }
    txs.push(tx("2026-03-18T12:30:00+07:00", -999)); // exactly at d
    expectInvariants(cps, txs, [
      "2025-12",
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
    ]);
  });

  it("projected only after the current Vietnam month", () => {
    // 30/11 18:00Z = 01/12 01:00 VN: December is current, not projected
    const late = "2026-11-30T18:00:00.000Z";
    expect(monthBalances([], agg, "2026-12", late).projected).toBe(false);
    expect(monthBalances([], agg, "2027-01", late).projected).toBe(true);
    expect(monthBalances([], agg, "2026-11", late).projected).toBe(false);
  });
});

describe("txAggregateFromList", () => {
  it("honours (after, until] and (after, until)", () => {
    const a = txAggregateFromList([
      tx("2026-11-01T00:00:00+07:00", 1),
      tx("2026-11-02T00:00:00+07:00", 10),
      tx("2026-11-03T00:00:00+07:00", 100),
    ]);
    const end = "2026-11-03T00:00:00+07:00";
    expect(a.net({ after: null, until: end, untilInclusive: true })).toBe(111);
    expect(a.net({ after: null, until: end, untilInclusive: false })).toBe(11);
    expect(a.net({ after: NOV1, until: end, untilInclusive: true })).toBe(110);
  });
});

describe("loan entries as signed amounts in the aggregate (PRD-05 §2)", () => {
  // lend 1.000.000 before, receive 300.000 after the checkpoint: the entry
  // before the checkpoint is inside the counted money, the one after moves it.
  it("entries before the checkpoint do not move the balance, after it they do", () => {
    const cps = [cp("c", "2026-11-10T00:00:00+07:00", 13_000_000)];
    const items = [
      tx("2026-11-05T09:00:00+07:00", -1_000_000), // lend principal
      tx("2026-11-12T09:00:00+07:00", 300_000), // lend repayment
    ];
    expect(bal(cps, items)).toBe(13_300_000);
    const mb = monthBalances(
      [cp("c0", "2026-10-01T00:00:00+07:00", 10_000_000), ...cps],
      txAggregateFromList(items),
      "2026-11",
      NOW,
    );
    expect(mb.opening).toBe(10_000_000);
    // 13.000.000 − (10.000.000 − 1.000.000)
    expect(mb.adjustments).toBe(4_000_000);
    expect(mb.closing).toBe(13_300_000);
  });
});

describe("dailyClosingBalances (PRD-06 §6 chart)", () => {
  const cps = sortCheckpoints([
    cp("c1", "2026-11-28T12:00:00+07:00", 1_000),
    cp("c2", "2026-12-02T15:00:00+07:00", 5_000),
  ]);
  const txs: Tx[] = [
    tx("2026-11-28T08:00:00+07:00", 999), // before c1: inside its amount
    tx("2026-11-28T20:00:00+07:00", -100),
    tx("2026-11-30T23:59:59+07:00", 50),
    tx("2026-12-02T10:00:00+07:00", 7), // before c2 the same day
    tx("2026-12-02T18:00:00+07:00", -200),
    tx("2026-12-04T00:00:00+07:00", 30),
  ];
  const days = [
    "2026-11-27",
    "2026-11-28",
    "2026-11-29",
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
  ];
  const dailyNet = new Map<string, number>();
  for (const t of txs) {
    const d = t.occurredAt.slice(0, 10);
    dailyNet.set(d, (dailyNet.get(d) ?? 0) + t.net);
  }
  const nextStart = (d: string) => {
    const [y, m, dd] = d.split("-").map(Number) as [number, number, number];
    return `${new Date(Date.UTC(y, m - 1, dd + 1)).toISOString().slice(0, 10)}T00:00:00+07:00`;
  };

  it("equals balanceBefore(next day 00:00) for every day", () => {
    const agg = txAggregateFromList(txs);
    const got = dailyClosingBalances(cps, agg, days, dailyNet);
    expect(got).toEqual(days.map((d) => balanceBefore(cps, agg, nextStart(d))));
    expect(got).toEqual([null, 900, 900, 950, 950, 4_800, 4_800, 4_830]);
  });

  it("queries the aggregate only when the governing checkpoint changes", () => {
    const inner = txAggregateFromList(txs);
    let calls = 0;
    const agg: TxAggregate = {
      net(r) {
        calls++;
        return inner.net(r);
      },
    };
    dailyClosingBalances(cps, agg, days, dailyNet);
    expect(calls).toBe(2); // 28/11 (c1) and 02/12 (c2)
  });
});

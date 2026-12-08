export type AlertKind = "over" | "warn" | "due";

export interface AlertTarget {
  pathname: string;
  params?: Record<string, string> | undefined;
}

export interface AlertItem {
  key: string;
  kind: AlertKind;
  source: "jar" | "loan";
  tone: "err" | "warn";
  tag: string;
  tagIcon: string;
  name: string;
  icon: string;
  color: string | null;
  period: string;
  bigNum: string;
  bigText: string;
  short: string;
  sub: string;
  hint: string;
  hasBar: boolean;
  barPct: number;
  spent: string;
  limit: string;
  act: string;
  actTarget: AlertTarget;
  linkLabel: string;
  linkTarget: AlertTarget;
  snoozeLabel: string;
  snoozeUntil: string;
  sortDate: string;
  jarId?: string | undefined;
  loanId?: string | undefined;
}

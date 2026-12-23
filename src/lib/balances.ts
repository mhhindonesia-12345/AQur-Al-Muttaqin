import type { DepositRecord, MemberRecord, MemberUsageRecord, ShahibulRecord } from '../types';

export interface MemberBalance {
  totalIn: number;
  qurbanUsed: number;
  manualUsed: number;
  totalUsed: number;
  availableBalance: number;
  activeAssignments: ShahibulRecord[];
  plannedAssignments: ShahibulRecord[];
  manualUsages: MemberUsageRecord[];
}

export function isDeductingStatus(status: ShahibulRecord['status']): boolean {
  return status === 'ditetapkan' || status === 'lunas';
}

export function computeMemberBalance(
  memberId: string,
  deposits: DepositRecord[],
  shahibul: ShahibulRecord[],
  memberUsages: MemberUsageRecord[],
  fallbackSavings = 0,
): MemberBalance {
  const verifiedDeposits = deposits.filter(
    (d) => d.memberId === memberId && d.status === 'terverifikasi',
  );
  const depositSum = verifiedDeposits.reduce((acc, d) => acc + d.amount, 0);
  const totalIn = verifiedDeposits.length > 0 ? depositSum : Math.max(0, fallbackSavings);

  const memberAssignments = shahibul.filter((s) => s.memberId === memberId);
  const activeAssignments = memberAssignments.filter((s) => isDeductingStatus(s.status));
  const plannedAssignments = memberAssignments.filter((s) => !isDeductingStatus(s.status));

  const qurbanUsed = activeAssignments.reduce((acc, s) => acc + s.sharePrice, 0);
  const manualUsages = memberUsages.filter((u) => u.memberId === memberId);
  const manualUsed = manualUsages.reduce((acc, u) => acc + u.amount, 0);

  const totalUsed = qurbanUsed + manualUsed;
  const availableBalance = totalIn - totalUsed;

  return {
    totalIn,
    qurbanUsed,
    manualUsed,
    totalUsed,
    availableBalance,
    activeAssignments,
    plannedAssignments,
    manualUsages,
  };
}

export function computeAllMemberBalances(
  members: MemberRecord[],
  deposits: DepositRecord[],
  shahibul: ShahibulRecord[],
  memberUsages: MemberUsageRecord[],
): Map<string, MemberBalance> {
  const map = new Map<string, MemberBalance>();
  for (const m of members) {
    map.set(
      m.id,
      computeMemberBalance(m.id, deposits, shahibul, memberUsages, m.totalVerifiedSavings),
    );
  }
  return map;
}

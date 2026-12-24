export interface ScheduledInstallment {
  installmentNumber: number;
  dueDate: Date;
  amount: string;
  principalAmount: string;
  interestAmount: string;
}

export interface DebtSchedule {
  installmentAmount: string;
  totalAmount: string;
  installments: ScheduledInstallment[];
}

const toCurrency = (cents: number) => (cents / 100).toFixed(2);

export function calculateDebtSchedule(
  principal: number,
  monthlyInterestRate: number,
  installmentCount: number,
  firstDueDate: Date,
): DebtSchedule {
  const principalCents = Math.round(principal * 100);
  const monthlyRate = monthlyInterestRate / 100;
  const paymentCents = monthlyRate === 0
    ? Math.round(principalCents / installmentCount)
    : Math.round(
        (principalCents * monthlyRate) /
        (1 - (1 + monthlyRate) ** -installmentCount),
      );
  const anchorDay = firstDueDate.getUTCDate();
  let balanceCents = principalCents;
  let totalCents = 0;

  const installments = Array.from({ length: installmentCount }, (_, index) => {
    const year = firstDueDate.getUTCFullYear();
    const month = firstDueDate.getUTCMonth() + index;
    const dueMonthEnd = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const dueDate = new Date(Date.UTC(
      year,
      month,
      Math.min(anchorDay, dueMonthEnd),
      12,
    ));
    const interestCents = Math.round(balanceCents * monthlyRate);
    const installmentPrincipalCents = index === installmentCount - 1
      ? balanceCents
      : Math.min(balanceCents, paymentCents - interestCents);
    const amountCents = installmentPrincipalCents + interestCents;

    balanceCents -= installmentPrincipalCents;
    totalCents += amountCents;

    return {
      installmentNumber: index + 1,
      dueDate,
      amount: toCurrency(amountCents),
      principalAmount: toCurrency(installmentPrincipalCents),
      interestAmount: toCurrency(interestCents),
    };
  });

  return {
    installmentAmount: toCurrency(paymentCents),
    totalAmount: toCurrency(totalCents),
    installments,
  };
}

declare function cn(...classes: unknown[]): string;

/** Classe de um selo que o server manda num e-mail: a lente `interface` é só do client.
 *
 *  Example: `sessionBadgeClass // 'rounded-full …'` */
export const sessionBadgeClass = cn('rounded-full transition-all bg-[#fff] p-[7px]');

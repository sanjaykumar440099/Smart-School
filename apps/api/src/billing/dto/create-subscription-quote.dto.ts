import { IsIn } from 'class-validator';

export class CreateSubscriptionQuoteDto {
  @IsIn(['BASIC', 'STANDARD', 'PREMIUM'])
  planCode!: 'BASIC' | 'STANDARD' | 'PREMIUM';

  @IsIn(['MONTHLY', 'HALF_YEARLY', 'ANNUAL'])
  billingInterval!: 'MONTHLY' | 'HALF_YEARLY' | 'ANNUAL';
}

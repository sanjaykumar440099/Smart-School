import { Transform } from 'class-transformer';
import { IsDateString, IsString, IsUUID, Matches } from 'class-validator';

class InvoiceAmount {
  @IsString()
  @Matches(/^(?!0+(?:\.0+)?$)(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/, {
    message: 'Enter a positive INR amount with up to two decimal places.',
  })
  amount!: string;
}
const normalize = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
export class IssueSubscriptionInvoice extends InvoiceAmount {
  @IsUUID() subscriptionId!: string;
  @Transform(normalize) @Matches(/^[A-Z0-9][A-Z0-9/_-]{0,63}$/) invoiceNumber!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) dueDate!: string;
}
export class RecordSubscriptionReceipt extends InvoiceAmount {
  @Transform(normalize) @Matches(/^[A-Z0-9][A-Z0-9/_-]{0,99}$/) reference!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) receivedDate!: string;
}

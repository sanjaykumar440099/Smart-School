import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { BillingInterval, Prisma } from '@smart-school/database-clients/platform';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';

type PricingPolicy = {
  currency: string;
  pricingStatus: string;
  schoolPricesExcludeTax: boolean;
  parentAnnualFee: number;
  teacherAnnualFee: number;
  schoolOnboardingFee: number;
  suggestedPilotWaivers: number;
  standardWebsiteIncluded: boolean;
  customDomainPricing: string;
  messagingPricing: string;
  premiumWebsitePricing: string;
  extraStorageAndIntegrations: string;
  paymentConvenienceFee: {
    minimum: number;
    percentage: number | null;
    maximum: number | null;
    status: string;
    illustrativePercentage: number;
  };
  paymentCollectionStatus: string;
  parentCollectionMethod: string;
};

const DEFAULT_POLICY: PricingPolicy = {
  currency: 'INR',
  pricingStatus: 'PROPOSED_PILOT_PRICING',
  schoolPricesExcludeTax: true,
  parentAnnualFee: 20,
  teacherAnnualFee: 0,
  schoolOnboardingFee: 1999,
  suggestedPilotWaivers: 3,
  standardWebsiteIncluded: true,
  customDomainPricing: 'AT_ACTUAL_COST',
  messagingPricing: 'USAGE_BASED',
  premiumWebsitePricing: 'QUOTE_BY_SCOPE',
  extraStorageAndIntegrations: 'OPTIONAL_ADD_ONS',
  paymentConvenienceFee: { minimum: 20, percentage: null, maximum: null, status: 'NOT_FINALIZED_OR_APPROVED', illustrativePercentage: 1 },
  paymentCollectionStatus: 'PROVIDER_APPROVAL_REQUIRED',
  parentCollectionMethod: 'NOT_DECIDED',
};

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PlatformPrismaService) {}

  async overview() {
    const [plans, config, schools, activeSubscriptions, pendingQuotes, receipts] = await Promise.all([
      this.prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { minimumStudentCount: 'asc' } }),
      this.prisma.platformConfig.findUnique({ where: { key: 'commercial-pricing' }, select: { value: true } }),
      this.prisma.school.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          name: true,
          status: true,
          createdAt: true,
          domains: { where: { isPrimary: true }, select: { hostname: true }, take: 1 },
          subscription: {
            select: {
              id: true,
              status: true,
              billingInterval: true,
              quotedPrice: true,
              startsAt: true,
              nextRenewalAt: true,
              plan: { select: { code: true, name: true } },
            },
          },
        },
      }),
      this.prisma.schoolSubscription.findMany({ where: { status: 'ACTIVE', OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }, select: { billingInterval: true, quotedPrice: true, plan: { select: { monthlyPrice: true, halfYearlyPrice: true, annualPrice: true } } } }),
      this.prisma.schoolSubscription.findMany({ where: { status: 'PENDING_PAYMENT' }, select: { quotedPrice: true } }),
      this.prisma.subscriptionInvoice.aggregate({ where: { status: 'PAID', paidAt: { not: null }, currency: 'INR' }, _sum: { amount: true } }),
    ]);
    const policy = (config?.value as unknown as PricingPolicy | undefined) ?? DEFAULT_POLICY;
    const publicPlans = plans.map((plan) => ({
      code: plan.code,
      name: plan.name,
      monthlyPrice: Number(plan.monthlyPrice),
      halfYearlyPrice: Number(plan.halfYearlyPrice),
      annualPrice: Number(plan.annualPrice),
      minimumStudentCount: plan.minimumStudentCount,
      studentLimit: plan.studentLimit,
      isActive: plan.isActive,
    }));
    const annualizedContractValue = activeSubscriptions.reduce((total, subscription) => {
      const price = Number(subscription.quotedPrice ?? this.priceForInterval(subscription.plan, subscription.billingInterval));
      return total + price * this.annualizationFactor(subscription.billingInterval);
    }, 0);
    return {
      currency: policy.currency,
      pricingStatus: policy.pricingStatus,
      policy,
      plans: publicPlans,
      schools: schools.map((school) => ({ ...school, subscription: school.subscription ? { ...school.subscription, quotedPrice: school.subscription.quotedPrice === null ? null : Number(school.subscription.quotedPrice) } : null })),
      metrics: {
        activeSchoolSubscriptions: activeSubscriptions.length,
        annualizedContractValue,
        pendingQuotes: pendingQuotes.length,
        pendingQuoteValue: pendingQuotes.reduce((total, { quotedPrice }) => total + Number(quotedPrice ?? 0), 0),
        collectedRevenue: Number(receipts._sum.amount ?? 0),
        collectionTracking: 'Recorded paid subscription invoices in INR.',
      },
      scenarios: this.scenarios(publicPlans, policy.parentAnnualFee),
    };
  }

  async createQuote(schoolId: string, actorUserId: string, planCode: string, billingInterval: BillingInterval) {
    const [school, plan] = await Promise.all([
      this.prisma.school.findUnique({ where: { id: schoolId }, select: { id: true, name: true, status: true } }),
      this.prisma.subscriptionPlan.findFirst({ where: { code: planCode, isActive: true } }),
    ]);
    if (!school) throw new NotFoundException({ code: 'SCHOOL_NOT_FOUND', message: 'The school was not found.' });
    if (!['ACTIVE', 'PROVISIONING'].includes(school.status)) throw new ConflictException({ code: 'SCHOOL_NOT_ACTIVE', message: 'Quotes are available for active schools and schools being provisioned.' });
    if (!plan) throw new NotFoundException({ code: 'SUBSCRIPTION_PLAN_NOT_FOUND', message: 'The selected pricing plan was not found.' });

    const quotedPrice = this.priceForInterval(plan, billingInterval);
    const subscription = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${schoolId}::uuid FOR UPDATE`;
      const current = await tx.school.findUniqueOrThrow({ where: { id: schoolId }, select: { status: true, subscription: { select: { status: true } } } });
      if (!['ACTIVE', 'PROVISIONING'].includes(current.status) || (current.subscription && current.subscription.status !== 'PENDING_PAYMENT')) {
        throw new ConflictException('This school is no longer eligible for a quote.');
      }
      const quote = await tx.schoolSubscription.upsert({
        where: { schoolId },
        create: { schoolId, planId: plan.id, status: 'PENDING_PAYMENT', billingInterval, startsAt: new Date(), quotedPrice },
        update: { planId: plan.id, status: 'PENDING_PAYMENT', billingInterval, startsAt: new Date(), quotedPrice, nextRenewalAt: null, endsAt: null },
        select: { id: true, status: true, billingInterval: true, quotedPrice: true, startsAt: true, plan: { select: { code: true, name: true } } },
      });
      await tx.platformAuditLog.create({
        data: {
          actorUserId,
          schoolId,
          action: 'billing.subscription.quote',
          entityType: 'SchoolSubscription',
          entityId: quote.id,
          metadata: { planCode, billingInterval, quotedPrice: Number(quotedPrice), currency: 'INR', chargeCreated: false },
        },
      });
      return quote;
    });
    return { ...subscription, quotedPrice: Number(subscription.quotedPrice), currency: 'INR', chargeCreated: false };
  }

  async schoolBilling(schoolId: string) {
    const [subscription, config] = await Promise.all([
      this.prisma.schoolSubscription.findUnique({
        where: { schoolId },
        select: {
          status: true,
          billingInterval: true,
          quotedPrice: true,
          startsAt: true,
          trialEndsAt: true,
          nextRenewalAt: true,
          endsAt: true,
          plan: { select: { code: true, name: true, studentLimit: true, monthlyPrice: true, halfYearlyPrice: true, annualPrice: true } },
          invoices: { select: { invoiceNumber: true, amount: true, currency: true, status: true, issuedAt: true, dueAt: true, paidAt: true }, orderBy: { issuedAt: 'desc' }, take: 20 },
        },
      }),
      this.prisma.platformConfig.findUnique({ where: { key: 'commercial-pricing' }, select: { value: true } }),
    ]);
    const policy = (config?.value as unknown as PricingPolicy | undefined) ?? DEFAULT_POLICY;
    return {
      subscription: subscription ? {
        ...subscription,
        quotedPrice: subscription.quotedPrice === null ? null : Number(subscription.quotedPrice),
        plan: {
          ...subscription.plan,
          monthlyPrice: Number(subscription.plan.monthlyPrice),
          halfYearlyPrice: Number(subscription.plan.halfYearlyPrice),
          annualPrice: Number(subscription.plan.annualPrice),
        },
        invoices: subscription.invoices.map((invoice) => ({ ...invoice, amount: Number(invoice.amount) })),
      } : null,
      pricingPolicy: {
        currency: policy.currency,
        pricingStatus: policy.pricingStatus,
        schoolPricesExcludeTax: policy.schoolPricesExcludeTax,
        parentAnnualFee: policy.parentAnnualFee,
        teacherAnnualFee: policy.teacherAnnualFee,
        standardWebsiteIncluded: policy.standardWebsiteIncluded,
        paymentCollectionStatus: policy.paymentCollectionStatus,
      },
      paymentAvailable: false,
    };
  }

  private scenarios(plans: { code: string; annualPrice: number }[], parentAnnualFee: number) {
    const basic = plans.find(({ code }) => code === 'BASIC')?.annualPrice ?? 0;
    const standard = plans.find(({ code }) => code === 'STANDARD')?.annualPrice ?? 0;
    const calculate = (schoolCount: number, planPrice: number, parentsPerSchool: number) => {
      const schoolSubscriptions = schoolCount * planPrice;
      const parentSubscriptions = schoolCount * parentsPerSchool * parentAnnualFee;
      return { schoolSubscriptions, parentSubscriptions, totalAnnualGross: schoolSubscriptions + parentSubscriptions };
    };
    return [
      { label: '3 Standard schools · 300 parents each', schools: 3, parentsPerSchool: 300, ...calculate(3, standard, 300) },
      { label: '3 Basic schools · 200 parents each', schools: 3, parentsPerSchool: 200, ...calculate(3, basic, 200) },
    ];
  }

  private priceForInterval(plan: { monthlyPrice: Prisma.Decimal; halfYearlyPrice: Prisma.Decimal; annualPrice: Prisma.Decimal }, interval: BillingInterval): Prisma.Decimal {
    if (interval === 'MONTHLY') return plan.monthlyPrice;
    if (interval === 'HALF_YEARLY') return plan.halfYearlyPrice;
    return plan.annualPrice;
  }

  private annualizationFactor(interval: BillingInterval): number {
    if (interval === 'MONTHLY') return 12;
    if (interval === 'HALF_YEARLY') return 2;
    return 1;
  }
}

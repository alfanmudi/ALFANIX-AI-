import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Info } from 'lucide-react';
import { createSubscriptionOrder, listUserOrders } from '../lib/firestoreService';
import { getText } from '../lib/i18n';
import type { Language, PlanTier, PlatformSettings, SubscriptionOrder } from '../lib/types';

interface PlansBillingViewProps {
  language: Language;
  userId: string | null;
  currentPlan: PlanTier;
  settings: PlatformSettings;
  onOpenAuth: () => void;
}

export function PlansBillingView({
  language,
  userId,
  currentPlan,
  settings,
  onOpenAuth,
}: PlansBillingViewProps) {
  const t = getText(language);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [orders, setOrders] = useState<SubscriptionOrder[]>([]);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!userId) {
      setOrders([]);
      return;
    }
    void listUserOrders(userId)
      .then(setOrders)
      .catch(() => {});
  }, [userId]);

  const computePrice = (monthly: number) =>
    billingCycle === 'annual' ? Math.round(monthly * 0.8) : monthly;

  const plans = [
    {
      id: 'free' as PlanTier,
      name: 'Free',
      audience: language === 'sw' ? 'Kwa matumizi binafsi ya mwanzo' : 'For getting started',
      price: 0,
      accent: '#20D6C2',
      features:
        language === 'sw'
          ? [
              'Mazungumzo ya msingi ya AI (EN & SW)',
              `Salio la picha ${settings.freeImageCredits} za mwanzo`,
              `Salio la video ${settings.freeVideoCredits} za mwanzo`,
              'Sauti ya msingi (STT & TTS)',
              'Uchambuzi wa picha na nyaraka',
            ]
          : [
              'Standard streaming AI chat (EN & SW)',
              `${settings.freeImageCredits} starter image credits`,
              `${settings.freeVideoCredits} starter video credits`,
              'Basic voice transcription & speech',
              'Image & document understanding',
            ],
    },
    {
      id: 'pro' as PlanTier,
      name: 'Pro',
      audience:
        language === 'sw' ? 'Kwa watayarishaji na wataalamu' : 'For creators & professionals',
      price: computePrice(settings.proPriceUsd),
      accent: '#3987FF',
      features:
        language === 'sw'
          ? [
              'Matumizi makubwa ya mazungumzo ya AI',
              'Salio la picha 150 kwa mwezi',
              'Salio la video 20 kwa mwezi',
              'Zana zote 10 za msaidizi',
              'Kipaumbele cha sauti na nyaraka',
            ]
          : [
              'High-volume streaming AI conversations',
              '150 image studio credits / month',
              '20 video studio credits / month',
              'All 10 specialized assistant tools',
              'Extended document & voice workflows',
            ],
    },
    {
      id: 'premium' as PlanTier,
      name: 'Premium',
      audience: language === 'sw' ? 'Kwa timu na mahitaji makubwa' : 'For teams & heavy production',
      price: computePrice(settings.premiumPriceUsd),
      accent: '#925CFF',
      features:
        language === 'sw'
          ? [
              'Viwango vya juu zaidi vya matumizi',
              'Salio la picha 500 kwa mwezi',
              'Salio la video 60 kwa mwezi',
              'Uchakataji wa kipaumbele',
              'Usimamizi wa akaunti ya biashara',
            ]
          : [
              'Highest available platform usage limits',
              '500 image studio credits / month',
              '60 video studio credits / month',
              'Priority processing queue',
              'Dedicated organization support',
            ],
    },
  ];

  const handleRequestPlan = async (planId: 'pro' | 'premium', price: number) => {
    if (!userId) {
      onOpenAuth();
      return;
    }
    setBusyPlan(planId);
    setNotice('');
    try {
      const orderId = await createSubscriptionOrder(userId, planId, price, billingCycle);
      setOrders((prev) => [
        {
          id: orderId,
          ownerId: userId,
          plan: planId,
          amountUsd: price,
          billingCycle,
          status: 'pending_provider_setup',
          provider: 'unconfigured',
        },
        ...prev,
      ]);
      setNotice(t.plans.pendingSuccess);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save request.');
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 bg-[#F4F6FB] dark:bg-[#101522] transition-colors">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-[#8BA8E0]/[0.12] pb-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
              {t.plans.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-[#A6AEC0] max-w-2xl">
              {t.plans.subtitle}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] shrink-0">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-white dark:bg-[#3987FF]/20 text-[#2563EB] dark:text-[#F5F7FF] shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-[#A6AEC0] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
              }`}
            >
              {t.plans.monthly}
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                billingCycle === 'annual'
                  ? 'bg-white dark:bg-[#3987FF]/20 text-[#2563EB] dark:text-[#F5F7FF] shadow-xs dark:shadow-none'
                  : 'text-slate-600 dark:text-[#A6AEC0] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
              }`}
            >
              {t.plans.annual}
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50/80 dark:bg-[#151B2B] border border-amber-200/80 dark:border-amber-400/25 p-4 flex items-start gap-3 text-xs leading-relaxed">
          <Info className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-800 dark:text-amber-200">
              {t.plans.paymentBannerTitle}
            </p>
            <p className="text-slate-700 dark:text-[#A6AEC0]">{t.plans.paymentBannerBody}</p>
          </div>
        </div>

        {notice && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/30 p-3.5 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {plans.map((plan) => {
            const isCurrent = currentPlan === plan.id;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-6 flex flex-col justify-between gap-6 border shadow-xs transition-colors ${
                  plan.id === 'pro'
                    ? 'bg-white dark:bg-[#182034] border-[#3987FF]/55 ring-1 ring-[#3987FF]/20'
                    : 'bg-white dark:bg-[#151B2B] border-slate-200 dark:border-[#8BA8E0]/[0.12]'
                }`}
              >
                <div className="space-y-5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
                        {plan.name}
                      </h2>
                      <span
                        className="h-1.5 w-8 rounded-full"
                        style={{ backgroundColor: plan.accent }}
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#A6AEC0]">{plan.audience}</p>
                  </div>

                  <div className="flex items-baseline gap-1">
                    <span className="font-display text-4xl font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                      ${plan.price}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-[#A6AEC0]">/ month</span>
                  </div>

                  <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-[#D5DCF0]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check
                          className="w-4 h-4 shrink-0 mt-0.5"
                          style={{ color: plan.accent }}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {isCurrent ? (
                  <div className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-[#8BA8E0]/[0.08] text-center text-xs font-medium text-slate-700 dark:text-[#F5F7FF]">
                    {t.plans.currentPlan}
                  </div>
                ) : plan.id === 'free' ? (
                  <div className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-[#8BA8E0]/[0.05] text-center text-xs text-slate-500 dark:text-[#A6AEC0]">
                    {t.plans.freeIncluded}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyPlan === plan.id}
                    onClick={() => void handleRequestPlan(plan.id as 'pro' | 'premium', plan.price)}
                    className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold transition-all disabled:opacity-50 ${
                      plan.id === 'pro'
                        ? 'alfinix-send-btn text-white'
                        : 'bg-[#925CFF]/15 dark:bg-[#925CFF]/22 border border-[#925CFF]/35 text-[#6D28D9] dark:text-[#F5F7FF] hover:bg-[#925CFF]/25 dark:hover:bg-[#925CFF]/32'
                    }`}
                  >
                    {busyPlan === plan.id ? '...' : t.plans.requestUpgrade}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {orders.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
              {language === 'sw' ? 'Maombi Yako ya Kuboresha' : 'Your Upgrade Requests'}
            </h2>
            <div className="overflow-x-auto rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/[0.12] shadow-xs">
              <table className="w-full text-sm">
                <thead className="text-xs text-slate-500 dark:text-[#A6AEC0] border-b border-slate-200 dark:border-[#8BA8E0]/[0.12]">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Plan</th>
                    <th className="text-left px-4 py-3 font-medium">Billing</th>
                    <th className="text-right px-4 py-3 font-medium">Amount</th>
                    <th className="text-left px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#8BA8E0]/[0.08]">
                  {orders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="px-4 py-3 capitalize text-slate-900 dark:text-[#F5F7FF]">
                        {ord.plan}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600 dark:text-[#A6AEC0]">
                        {ord.billingCycle}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-[#F5F7FF]">
                        ${ord.amountUsd}
                      </td>
                      <td className="px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
                        {ord.status.replace(/_/g, ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

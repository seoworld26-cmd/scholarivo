import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Info } from "lucide-react";

interface Feature {
  text: string;
  badge?: "Planned" | "Beta" | "Coming Soon";
}

interface Plan {
  id: string;
  name: string;
  price: string;
  priceDetail: string;
  description: string;
  badge?: string;
  features: Feature[];
  cta: string;
  current: boolean;
}

const plans: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    price: "Free",
    priceDetail: "USD",
    description: "Build your academic presence at no cost.",
    features: [
      { text: "Personal academic page (Classic themes)" },
      { text: "Manual metrics input" },
      { text: "Basic share cards" },
      { text: "Basic Download Studio templates limited" },
      { text: "Blog Studio: 1 draft only" },
    ],
    cta: "Current Plan",
    current: true,
  },
  {
    id: "professional",
    name: "Professional",
    price: "$9",
    priceDetail: "USD/month",
    description: "For active scholars expanding their reach.",
    badge: "Most Popular",
    features: [
      { text: "Download Studio included" },
      { text: "Blog Studio included (unlimited posts)" },
      { text: "Share blog posts to LinkedIn, FB, X" },
      { text: "AI writing tools limited", badge: "Coming Soon" },
      { text: "Join Scholarivo Network directory" },
      { text: "Inbound collaboration requests panel" },
    ],
    cta: "Upgrade",
    current: false,
  },
  {
    id: "premium",
    name: "Premium",
    price: "$19",
    priceDetail: "USD/month",
    description: "Full research automation for senior academics.",
    features: [
      { text: "All CV templates (Classic, Modern, Executive...)" },
      { text: "AI CV Generator", badge: "Coming Soon" },
      { text: "Advanced Blog Studio" },
      { text: "Network tagging of connected scholars" },
      { text: "SEO tools & search engine meta config" },
      { text: "Priority support response" },
    ],
    cta: "Upgrade",
    current: false,
  },
];

export function AdminBilling() {
  const getBadgeColor = (badge?: "Planned" | "Beta" | "Coming Soon") => {
    if (badge === "Beta") return "bg-green-500/10 text-green-500 border-none font-semibold text-[8px] px-1 py-px";
    if (badge === "Coming Soon") return "bg-blue-500/10 text-blue-500 border-none font-semibold text-[8px] px-1 py-px";
    return "bg-amber-500/10 text-amber-500 border-none font-semibold text-[8px] px-1 py-px";
  };

  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Plans & Billing</h1>
        <p className="text-muted-foreground mt-0.5">Choose the plan that fits your academic research profile</p>
      </div>

      <div className="flex items-start gap-2 rounded-lg bg-blue-50/50 dark:bg-blue-950/10 border border-blue-100 dark:border-blue-900/30 p-3">
        <Info className="h-4 w-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
        <p className="text-xs text-blue-700 dark:text-blue-300">
          Payment processing is simulated for design previews. Plan tiers are currently in development.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className={`rounded-xl border-2 p-5 flex flex-col justify-between relative bg-card ${
              plan.id === "professional" ? "border-primary shadow-md" : "border-border/80"
            }`}
          >
            {plan.badge && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                <Badge className="text-[10px] font-semibold tracking-wide uppercase px-2 py-0.5">{plan.badge}</Badge>
              </div>
            )}
            
            <div className="space-y-4">
              <div>
                <h3 className="font-bold text-base">{plan.name}</h3>
                <div className="flex items-baseline gap-1 mt-1.5">
                  <p className="text-xl font-extrabold text-primary">{plan.price}</p>
                  <p className="text-xs text-muted-foreground">{plan.priceDetail}</p>
                </div>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{plan.description}</p>
              </div>

              {/* Reduced line height and spacing */}
              <div className="space-y-2.5 pt-2 border-t border-border/40">
                {plan.features.map((feature, fIdx) => (
                  <div key={fIdx} className="flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-green-500 mt-0.5 shrink-0" />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-foreground/95 leading-normal">{feature.text}</span>
                      {feature.badge && (
                        <Badge variant="secondary" className={getBadgeColor(feature.badge)}>
                          {feature.badge}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-5 mt-auto">
              <Button
                className="w-full h-9 text-xs font-semibold"
                variant={plan.current ? "outline" : "default"}
                disabled={plan.current}
              >
                {plan.cta}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

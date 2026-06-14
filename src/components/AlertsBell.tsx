// @ts-nocheck
import { useQuery } from "@tanstack/react-query";
import { Bell, AlertTriangle, AlertCircle, Info } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { computeAlerts, loadAlertSettings, type AlertSeverity } from "@/lib/alerts";

const ICON: Record<AlertSeverity, typeof Bell> = {
  critical: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};
const TONE: Record<AlertSeverity, string> = {
  critical: "text-destructive",
  warning: "text-warning",
  info: "text-muted-foreground",
};

export function AlertsBell() {
  const { data: alerts = [] } = useQuery({
    queryKey: ["alerts"],
    queryFn: async () => computeAlerts(await loadAlertSettings()),
    refetchInterval: 60_000,
  });
  const count = alerts.length;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative">
          <Bell className="h-4 w-4" />
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] leading-[1.1rem] text-center font-medium">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="px-3 py-2 border-b flex items-center justify-between">
          <div className="text-sm font-medium">Alerts</div>
          <div className="text-xs text-muted-foreground">{count} active</div>
        </div>
        <div className="max-h-[60vh] overflow-auto">
          {alerts.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              All clear — nothing needs attention.
            </div>
          ) : (
            alerts.map((a) => {
              const Icon = ICON[a.severity];
              const body = (
                <div className="flex items-start gap-3 px-3 py-2.5 hover:bg-muted/40 border-b last:border-b-0">
                  <Icon className={`h-4 w-4 mt-0.5 ${TONE[a.severity]}`} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{a.title}</div>
                    <div className="text-xs text-muted-foreground">{a.detail}</div>
                  </div>
                </div>
              );
              return a.href ? (
                <Link key={a.id} to={a.href}>
                  {body}
                </Link>
              ) : (
                <div key={a.id}>{body}</div>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface PeriodFilterModalProps {
  open: boolean;
  onClose: () => void;
  onApply: (from: Date | undefined, to: Date | undefined, preset: string) => void;
}

const QUICK_FILTERS = ["All Time", "This Year", "Last Year", "Last 3 Years", "Last 5 Years"];

export function PeriodFilterModal({ open, onClose, onApply }: PeriodFilterModalProps) {
  const [from, setFrom] = useState<Date | undefined>();
  const [to, setTo] = useState<Date | undefined>();
  const [preset, setPreset] = useState("All Time");

  const handlePreset = (p: string) => {
    setPreset(p);
    const now = new Date();
    if (p === "All Time") {
      setFrom(undefined);
      setTo(undefined);
    } else if (p === "This Year") {
      setFrom(new Date(now.getFullYear(), 0, 1));
      setTo(new Date(now.getFullYear(), 11, 31));
    } else if (p === "Last Year") {
      setFrom(new Date(now.getFullYear() - 1, 0, 1));
      setTo(new Date(now.getFullYear() - 1, 11, 31));
    } else if (p === "Last 3 Years") {
      setFrom(new Date(now.getFullYear() - 3, 0, 1));
      setTo(now);
    } else if (p === "Last 5 Years") {
      setFrom(new Date(now.getFullYear() - 5, 0, 1));
      setTo(now);
    }
  };

  const handleReset = () => {
    setFrom(undefined);
    setTo(undefined);
    setPreset("All Time");
  };

  const handleApply = () => {
    onApply(from, to, preset);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Filter by Period</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Quick Filters</Label>
            <div className="flex flex-wrap gap-2">
              {QUICK_FILTERS.map((f) => (
                <Button
                  key={f}
                  variant={preset === f ? "default" : "outline"}
                  size="sm"
                  onClick={() => handlePreset(f)}
                >
                  {f}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium">From</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn("w-full justify-start text-left font-normal", !from && "text-muted-foreground")}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {from ? format(from, "PP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={from} onSelect={setFrom} />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">To</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn("w-full justify-start text-left font-normal", !to && "text-muted-foreground")}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {to ? format(to, "PP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={to} onSelect={setTo} />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={handleReset} className="flex-1">Reset</Button>
            <Button onClick={handleApply} className="flex-1">Apply</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

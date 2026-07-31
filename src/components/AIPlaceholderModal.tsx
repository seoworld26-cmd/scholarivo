import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Info } from "lucide-react";
import { toast } from "sonner";

interface AIPlaceholderModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Optional preview element shown as the input context (e.g. a card, a publication title) */
  inputPreview?: React.ReactNode;
  /** Optional pre-filled input text */
  inputText?: string;
  /** Label for the input area */
  inputLabel?: string;
  /** Style presets to choose from */
  presets?: string[];
  /** Message shown in the info banner */
  infoMessage?: string;
}

const DEFAULT_PRESETS = ["Professional", "Concise", "Detailed", "Academic", "Engaging"];

export function AIPlaceholderModal({
  open,
  onClose,
  title,
  inputPreview,
  inputText = "",
  inputLabel = "Input",
  presets = DEFAULT_PRESETS,
  infoMessage = "AI integration will be connected in a future premium version.",
}: AIPlaceholderModalProps) {
  const [prompt, setPrompt] = useState("");
  const [preset, setPreset] = useState(presets[0]);
  const [output] = useState("");

  const handleGenerate = () => {
    toast.info("AI integration will be connected in a future premium version.");
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            {title}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {inputPreview && (
            <div className="rounded-xl border border-border bg-muted/30 p-4">
              {inputPreview}
            </div>
          )}

          <div className="space-y-2">
            <Label>{inputLabel}</Label>
            <Textarea
              value={inputText}
              readOnly={!!inputText}
              placeholder={inputText ? "" : "Paste or enter the text to process..."}
              rows={3}
              onChange={(e) => !inputText && setPrompt(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Prompt</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe what you want the AI to do with this content..."
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label>Style Preset</Label>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <Badge
                  key={p}
                  variant={preset === p ? "default" : "outline"}
                  className="cursor-pointer hover:bg-primary/10 transition-colors"
                  onClick={() => setPreset(p)}
                >
                  {p}
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Output Preview</Label>
            <Textarea
              value={output}
              readOnly
              placeholder="AI-generated output will appear here..."
              rows={4}
              className="bg-muted/30"
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3">
            <Info className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-700">{infoMessage}</p>
          </div>

          <Button className="w-full gap-2" onClick={handleGenerate}>
            <Sparkles className="h-4 w-4" />
            Generate
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

import { useState, useRef, useEffect } from "react";
import { Check, Plus, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NamedRow } from "@/lib/bets";

type Props = {
  label: string;
  placeholder: string;
  items: NamedRow[];
  value: string | null;
  onChange: (id: string | null) => void;
  onCreate: (name: string) => Promise<unknown>;
  emptyLabel?: string;
};

export function NameCombobox({
  label,
  placeholder,
  items,
  value,
  onChange,
  onCreate,
  emptyLabel = "Nenhum",
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedItem = items.find((item) => item.id === value);
  const displayValue = selectedItem ? selectedItem.name : value ? "" : emptyLabel;

  const filtered = items.filter((item) =>
    item.name.toLowerCase().includes(search.toLowerCase())
  );

  const exactMatch = items.some(
    (item) => item.name.toLowerCase() === search.trim().toLowerCase()
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="space-y-2 relative" ref={containerRef}>
      <Label className="text-slate-700 font-medium">{label}</Label>
      <div
        onClick={() => setOpen(!open)}
        className="flex h-10 w-full items-center justify-between rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 cursor-pointer shadow-sm hover:border-slate-400"
      >
        <span className={!selectedItem && value ? "text-slate-500" : "text-slate-900"}>
          {displayValue}
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-slate-200 bg-white p-1 text-slate-900 shadow-lg">
          <div className="p-1">
            <Input
              placeholder={placeholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-slate-400"
              autoFocus
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1 space-y-0.5">
            <div
              onClick={() => {
                onChange(null);
                setOpen(false);
                setSearch("");
              }}
              className="flex items-center justify-between rounded-sm px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <span>{emptyLabel}</span>
              {!value && <Check className="h-4 w-4 text-slate-900" />}
            </div>

            {filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  onChange(item.id);
                  setOpen(false);
                  setSearch("");
                }}
                className="flex items-center justify-between rounded-sm px-2 py-1.5 text-sm text-slate-900 hover:bg-slate-100 cursor-pointer font-medium"
              >
                <span>{item.name}</span>
                {item.id === value && <Check className="h-4 w-4 text-emerald-600" />}
              </div>
            ))}

            {search.trim() && !exactMatch && (
              <div
                onClick={async () => {
                  const created = (await onCreate(search.trim())) as NamedRow;
                  if (created?.id) {
                    onChange(created.id);
                  }
                  setOpen(false);
                  setSearch("");
                }}
                className="flex items-center gap-2 rounded-sm px-2 py-2 text-sm text-emerald-600 hover:bg-emerald-50 cursor-pointer font-semibold border-t border-slate-100 mt-1"
              >
                <Plus className="h-4 w-4" />
                <span>Adicionar "{search.trim()}"</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
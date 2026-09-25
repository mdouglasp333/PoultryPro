type SaleChangeFieldsProps = {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  tendered: string;
  onTenderedChange: (value: string) => void;
  changeGiven: string;
  onChangeGivenChange: (value: string) => void;
  amountToCollect: number;
};

export function validateChangeFields(tendered: string, changeGiven: string, expectedNet: number): string | null {
  const received = Number(tendered);
  const returned = Number(changeGiven);
  if (
    tendered.trim() === "" || changeGiven.trim() === "" ||
    !Number.isSafeInteger(received) || !Number.isSafeInteger(returned) ||
    received < 0 || returned <= 0 || returned > received
  ) return "Enter valid cash tendered and change given (whole UGX amounts).";
  if (received - returned !== Math.round(expectedNet)) {
    return `Cash tendered minus change given must equal UGX ${Math.round(expectedNet).toLocaleString()} retained.`;
  }
  return null;
}

export function SaleChangeFields({
  enabled, onEnabledChange, tendered, onTenderedChange, changeGiven, onChangeGivenChange, amountToCollect,
}: SaleChangeFieldsProps) {
  const net = tendered !== "" && changeGiven !== "" ? Number(tendered) - Number(changeGiven) : null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm space-y-3">
      <label className="flex items-center gap-2 font-semibold text-amber-900 cursor-pointer">
        <input type="checkbox" checked={enabled} onChange={e => onEnabledChange(e.target.checked)} className="accent-amber-700" />
        Give change back to customer
      </label>
      {enabled && (
        <>
          <p className="text-xs text-amber-900/80">
            Enter the cash handed to you and the change you returned. Only UGX {Math.round(amountToCollect).toLocaleString()} will stay in Cash at Hand.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="font-medium text-xs text-amber-900">
              Cash tendered (UGX)
              <input type="number" min={0} step={1} required value={tendered} onChange={e => onTenderedChange(e.target.value)}
                placeholder="e.g. 100000" className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-foreground" />
            </label>
            <label className="font-medium text-xs text-amber-900">
              Change given (UGX)
              <input type="number" min={1} step={1} required value={changeGiven} onChange={e => onChangeGivenChange(e.target.value)}
                placeholder="e.g. 2000" className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-foreground" />
            </label>
          </div>
          {net !== null && (
            <p className={`text-xs font-semibold ${net === Math.round(amountToCollect) ? "text-green-700" : "text-red-700"}`}>
              Net retained: UGX {Number.isFinite(net) ? net.toLocaleString() : "—"} · Required: UGX {Math.round(amountToCollect).toLocaleString()}
            </p>
          )}
        </>
      )}
    </div>
  );
}
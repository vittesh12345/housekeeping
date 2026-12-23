import { cleanZip } from "./normalize";
import { FIELD_LABELS } from "./rules";
import { show } from "./format";
import type { DecisionPayload, FieldItem, LookalikeItem, Snapshot } from "./types";

type Checked = { title: string; payload: DecisionPayload } | { error: string; gone?: boolean };

/**
 * Checks a person's answer against the question as it stands now. People may
 * overrule the believable-range limits (a $6M house can exist), but not type
 * something that isn't a price, a size or a ZIP in the right state.
 */
export function checkDecision(snapshot: Snapshot, itemKey: string, input: unknown): Checked {
  const item = snapshot.items.find((i) => i.key === itemKey);
  if (!item) return { error: "This question is no longer open. Someone answered it, or new data settled it.", gone: true };
  const payload = (input ?? {}) as Record<string, unknown>;
  return item.kind === "field" ? checkField(snapshot, item, payload) : checkLookalike(snapshot, item, payload);
}

function checkField(snapshot: Snapshot, item: FieldItem, payload: Record<string, unknown>): Checked {
  const house = snapshot.houses.find((h) => h.key === item.houseKey)!;
  const subject = `${FIELD_LABELS[item.field]} for ${house.values.address}`;
  switch (payload.action) {
    case "reject":
      return { title: `Rejected ${house.values.address}.`, payload: { action: "reject" } };
    case "blank":
      if (item.field === "list_price") return { error: "A house can't be exported without a price. Enter one or reject the house." };
      return { title: `${subject} left blank.`, payload: { action: "blank" } };
    case "approve":
      if (!item.suggestion?.value) return { error: "There is no suggestion to approve." };
      return { title: `${subject} set to ${show(item.field, item.suggestion.value)}.`, payload: { action: "approve", value: item.suggestion.value } };
    case "edit": {
      const text = String(payload.value ?? "").trim();
      if (item.field === "zip") {
        const cell = cleanZip(text, String(house.values.state));
        if (cell.value === null) return { error: cell.state === "missing" ? "Enter a ZIP." : cell.reason! };
        return { title: `${subject} set to ${cell.value}.`, payload: { action: "edit", value: cell.value } };
      }
      const value = Number(text.replace(/[$,\s]/g, ""));
      if (!text || !Number.isFinite(value) || value <= 0 || value > 1e9) return { error: "Enter a number above zero." };
      return { title: `${subject} set to ${show(item.field, value)}.`, payload: { action: "edit", value } };
    }
    default:
      return { error: "Choose approve, edit or reject." };
  }
}

function checkLookalike(snapshot: Snapshot, item: LookalikeItem, payload: Record<string, unknown>): Checked {
  const { members } = item;
  if (payload.action === "separate") {
    return { title: `${members.length} look-alike addresses kept as separate houses.`, payload: { action: "separate", members } };
  }
  if (payload.action !== "merge") return { error: "Choose whether these are one house or separate houses." };
  const same = Array.isArray(payload.same) ? [...new Set(payload.same.map(String))] : [];
  const into = String(payload.into ?? "");
  if (same.length < 2) return { error: "Tick at least two addresses that are the same house." };
  if (!same.every((k) => members.includes(k)) || !same.includes(into)) return { error: "Pick the correct address from the ones you ticked." };
  const address = snapshot.houses.find((h) => h.key === into)!.values.address;
  return { title: `${same.length} addresses combined into ${address}.`, payload: { action: "merge", members, same, into } };
}

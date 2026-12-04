import { userMessage } from "../../data/errors";
import type { GoalSubmitParams } from "./goal-submit-types";
import { validateGoalSubmission } from "./jar-goal-logic";
import { parseDmy } from "./jar-shared";
import { useGoalCreate } from "./use-goal-create";
import { useGoalUpdate } from "./use-goal-update";

/** Logic submit tạo/sửa mục tiêu (tách khỏi `use-goal-form.ts`). */
export function useGoalSubmit(params: GoalSubmitParams) {
  const creation = useGoalCreate(params);
  const change = useGoalUpdate(params);
  const submit = async () => {
    params.setError(null);
    if (params.repeatError) return params.setError(params.repeatError);
    if (params.feedMode === "fixed" && params.monthlyFeed <= 0) {
      return params.setError("Nhập số tiền tách mỗi tháng lớn hơn 0.");
    }
    const deadlineIso = parseDmy(params.deadlineDmy);
    const validationError = validateGoalSubmission({
      isEdit: params.isEdit,
      name: params.name,
      parent: params.selectedParent,
      target: params.targetVal > 0 ? params.targetVal : null,
      deadline: deadlineIso,
      startDate: params.existing?.startDate ?? params.today,
      feedBps: params.feedMode === "percent" ? params.effectiveFeedBps : 0,
      siblingBps: params.siblingBps,
      initTransfer: params.initVal,
    });
    if (validationError || !deadlineIso) {
      return params.setError(
        validationError ?? "Ngày hạn không hợp lệ (dd/mm/yyyy).",
      );
    }
    const values = {
      deadlineIso,
      feedBps: params.feedMode === "percent" ? params.effectiveFeedBps : null,
      feedMonthly:
        params.feedMode === "fixed" ? params.effectiveMonthlyFeed : null,
    };
    try {
      if (params.isEdit && params.editId) await change.update(values);
      else await creation.create(values);
    } catch (cause) {
      params.setError(userMessage(cause));
    }
  };
  return { busy: creation.pending || change.pending, submit };
}

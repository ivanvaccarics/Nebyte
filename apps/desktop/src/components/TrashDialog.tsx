import type { TrashFlow } from "../lib/useTrash";
import { ConfirmDialog } from "./ConfirmDialog";
import { TrashResultDialog } from "./TrashResultDialog";

export function TrashDialog({ flow }: { flow: TrashFlow }) {
  return (
    <>
      <ConfirmDialog
        open={flow.open}
        items={flow.items}
        busy={flow.busy}
        error={flow.error}
        onClose={flow.close}
        onConfirm={flow.confirm}
      />
      <TrashResultDialog flow={flow} />
    </>
  );
}

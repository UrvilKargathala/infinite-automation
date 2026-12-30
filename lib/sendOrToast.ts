import { toast } from "sonner";
import { apiSend, errorMessage } from "@/lib/apiSend";

/** apiSend, but the reason is also shown to the user. It still throws, so the caller can keep its form open. */
export async function sendOrToast<T>(...args: Parameters<typeof apiSend>): Promise<T> {
  try {
    return await apiSend<T>(...args);
  } catch (err) {
    toast.error(errorMessage(err));
    throw err;
  }
}

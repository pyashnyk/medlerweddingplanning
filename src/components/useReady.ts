import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/**
 * False until the page's scripts are running. A tap before then would look
 * selected without being saved, so controls stay disabled until it's true.
 */
export const useReady = () => useSyncExternalStore(noSubscription, () => true, () => false);

/** System controls are available in Android builds that include JustPullRest. */
export interface PhoneTimer {
  floatTimer?: () => void;
  notificationsBlocked: boolean;
  openSettings: () => void;
}

export function usePhoneTimer(_endAt: number, _duration: number): PhoneTimer | undefined {
  return undefined;
}

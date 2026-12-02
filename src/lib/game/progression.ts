type LockedAnswer = { trip_index: number; answered: boolean };

export function hasPendingAnswers(brakes: LockedAnswer[], tripIndex: number) {
  return brakes.some((brake) => brake.trip_index === tripIndex && !brake.answered);
}
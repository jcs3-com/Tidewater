import {handleIntake} from '../../worker/src/intake.js';

// Same-origin client document drop; see worker/src/intake.js.
export function onRequest(context) {
  const origin = new URL(context.request.url).origin;
  return handleIntake(context.request, {...context.env, ALLOWED_ORIGIN: context.env.ALLOWED_ORIGIN || origin});
}

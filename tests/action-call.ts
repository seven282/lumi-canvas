// Typed action invocation for integration tests (#513): the
// response type flows from the action definition instead of
// never/any, so property access on results typechecks.
export type AnyAction<R> = {
  request: { parse: (args: unknown) => unknown };
  handler: (ctx: never, args: never) => Promise<R>;
};
export const callAction = async <R>(
  action: AnyAction<R>,
  ctx: unknown,
  args: unknown,
): Promise<R> =>
  action.handler(ctx as never, action.request.parse(args) as never);

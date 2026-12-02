import { AppError } from '../utils/AppError.js';

// Usage: router.post('/', validate({ body: createArticleSchema }), controller.create)
// Parsed, cleaned data is placed on req.validated (body, query, params).
export const validate = (schemas) => (req, res, next) => {
  const validated = {};
  const problems = [];

  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;

    const result = schemas[part].safeParse(req[part]);
    if (result.success) {
      validated[part] = result.data;
    } else {
      for (const issue of result.error.issues) {
        const path = issue.path.length ? `.${issue.path.join('.')}` : '';
        problems.push(`${part}${path}: ${issue.message}`);
      }
    }
  }

  if (problems.length) {
    return next(new AppError(problems.join('; '), 400, 'VALIDATION'));
  }

  req.validated = validated;
  next();
};

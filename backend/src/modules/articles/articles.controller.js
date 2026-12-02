import {
    articleIdParamSchema,
    createArticleSchema,
    listArticlesQuerySchema,
    updateArticleSchema,
} from './articles.schema.js';
import {
    createNewArticle,
    getAllArticles,
    getArticleById,
    removeArticleById,
    updateArticleById,
} from './articles.service.js';

function sendDomainError(res, next, err) {
    if (err.statusCode) {
        return res.status(err.statusCode).json({
            error: {
                code: err.code || 'ERROR',
                message: err.message,
            },
        });
    }
    return next(err);
}

export async function listArticlesHandler(req, res, next) {
    try {
        const parsedQuery = listArticlesQuerySchema.safeParse(req.query);
        if (!parsedQuery.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid query parameters',
                    details: parsedQuery.error.flatten(),
                },
            });
        }

        const articles = await getAllArticles(parsedQuery.data);
        return res.status(200).json({ articles });
    } catch (err) {
        return sendDomainError(res, next, err);
    }
}

export async function getArticleByIdHandler(req, res, next) {
    try {
        const parsedParams = articleIdParamSchema.safeParse(req.params);
        if (!parsedParams.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid article ID',
                    details: parsedParams.error.flatten(),
                },
            });
        }

        const article = await getArticleById(parsedParams.data.id);
        return res.status(200).json({ article });
    } catch (err) {
        return sendDomainError(res, next, err);
    }
}

export async function createArticleHandler(req, res, next) {
    try {
        const parsedBody = createArticleSchema.safeParse(req.body);
        if (!parsedBody.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid article payload',
                    details: parsedBody.error.flatten(),
                },
            });
        }

        const article = await createNewArticle(parsedBody.data, req.user.id);
        return res.status(201).json({ article });
    } catch (err) {
        return sendDomainError(res, next, err);
    }
}

export async function updateArticleHandler(req, res, next) {
    try {
        const parsedParams = articleIdParamSchema.safeParse(req.params);
        if (!parsedParams.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid article ID',
                    details: parsedParams.error.flatten(),
                },
            });
        }

        const parsedBody = updateArticleSchema.safeParse(req.body);
        if (!parsedBody.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid article update payload',
                    details: parsedBody.error.flatten(),
                },
            });
        }

        const article = await updateArticleById(
            parsedParams.data.id,
            parsedBody.data,
            req.user.id,
        );
        return res.status(200).json({ article });
    } catch (err) {
        return sendDomainError(res, next, err);
    }
}

export async function deleteArticleHandler(req, res, next) {
    try {
        const parsedParams = articleIdParamSchema.safeParse(req.params);
        if (!parsedParams.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid article ID',
                    details: parsedParams.error.flatten(),
                },
            });
        }

        const deleted = await removeArticleById(parsedParams.data.id);
        return res.status(200).json({ deleted });
    } catch (err) {
        return sendDomainError(res, next, err);
    }
}
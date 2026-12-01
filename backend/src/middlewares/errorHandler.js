export const errorHandler = (err, req, res, next) => {
    const statusCode = err.statusCode || 500;
    if (statusCode === 500) console.error(err);

    res.status(statusCode).json({
        error: {
            code: err.code || 'INTERNAL_ERROR',
            message: statusCode === 500 ? 'Something went wrong' : err.message,
        },
    });
};
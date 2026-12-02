import {
    createUserSchema,
    userIdParamSchema,
    updateUserStatusSchema,
} from './users.schema.js';
import {
    createNewUser,
    getAllUsers,
    setUserActiveStatus,
} from './users.service.js';

export async function createUserHandler(req, res, next) {
    try {
        const parsed = createUserSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid user payload',
                    details: parsed.error.flatten(),
                },
            });
        }

        const user = await createNewUser(parsed.data);
        return res.status(201).json({ user });
    } catch (err) {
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
}

export async function listUsersHandler(req, res, next) {
    try {
        const users = await getAllUsers();
        return res.status(200).json({ users });
    } catch (err) {
        return next(err);
    }
}

export async function updateUserStatusHandler(req, res, next) {
    try {
        const parsedParams = userIdParamSchema.safeParse(req.params);
        if (!parsedParams.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid user ID',
                    details: parsedParams.error.flatten(),
                },
            });
        }

        const parsedBody = updateUserStatusSchema.safeParse(req.body);
        if (!parsedBody.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid status payload',
                    details: parsedBody.error.flatten(),
                },
            });
        }

        const user = await setUserActiveStatus({
            targetUserId: parsedParams.data.id,
            active: parsedBody.data.active,
            actorUserId: req.user.id,
        });

        return res.status(200).json({ user });
    } catch (err) {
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
}
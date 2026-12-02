import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import {
    createUserHandler,
    listUsersHandler,
    updateUserStatusHandler,
} from './users.controller.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', listUsersHandler);
router.post('/', createUserHandler);
router.patch('/:id/status', updateUserStatusHandler);

export default router;
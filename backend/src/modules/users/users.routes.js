import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { createUserHandler, listUsersHandler } from './users.controller.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', listUsersHandler);
router.post('/', createUserHandler);

export default router;
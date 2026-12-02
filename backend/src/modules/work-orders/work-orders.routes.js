import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import {
    createWorkOrderHandler,
    deleteWorkOrderByIdHandler,
    getWorkOrderByIdHandler,
    listWorkOrdersHandler,
    updateWorkOrderByIdHandler,
} from './work-orders.controller.js';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'editor', 'viewer'), listWorkOrdersHandler);
router.get('/:id', authorize('admin', 'editor', 'viewer'), getWorkOrderByIdHandler);
router.post('/', authorize('admin', 'editor'), createWorkOrderHandler);
router.patch('/:id', authorize('admin', 'editor'), updateWorkOrderByIdHandler);
router.delete('/:id', authorize('admin'), deleteWorkOrderByIdHandler);

export default router;
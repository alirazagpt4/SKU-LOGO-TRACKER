import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import {
    createSocialItemHandler,
    deleteSocialItemHandler,
    listSocialItemsHandler,
    updateSocialItemHandler,
} from '../social-items/social-items.controller.js';
import {
    createShootItemHandler,
    deleteShootItemHandler,
    listShootItemsHandler,
    updateShootItemHandler,
} from '../shoot-items/shoot-items.controller.js';
import {
    createWorkOrderHandler,
    deleteWorkOrderByIdHandler,
    getWorkOrderByIdHandler,
    listShootEligibleArticlesHandler,
    listSocialEligibleArticlesHandler,
    listWorkOrdersHandler,
    updateWorkOrderByIdHandler,
} from './work-orders.controller.js';

const router = Router();

router.use(authenticate);

router.get('/social/eligible-articles', authorize('admin', 'editor', 'viewer'), listSocialEligibleArticlesHandler);
router.patch('/social-items/:itemId', authorize('admin', 'editor'), updateSocialItemHandler);
router.delete('/social-items/:itemId', authorize('admin', 'editor'), deleteSocialItemHandler);

router.get('/webshoot/eligible-articles', authorize('admin', 'editor', 'viewer'), listShootEligibleArticlesHandler);
router.patch('/shoot-items/:itemId', authorize('admin', 'editor'), updateShootItemHandler);
router.delete('/shoot-items/:itemId', authorize('admin', 'editor'), deleteShootItemHandler);

router.get('/:id/social-items', authorize('admin', 'editor', 'viewer'), listSocialItemsHandler);
router.post('/:id/social-items', authorize('admin', 'editor'), createSocialItemHandler);

router.get('/:id/shoot-items', authorize('admin', 'editor', 'viewer'), listShootItemsHandler);
router.post('/:id/shoot-items', authorize('admin', 'editor'), createShootItemHandler);

router.get('/', authorize('admin', 'editor', 'viewer'), listWorkOrdersHandler);
router.get('/:id', authorize('admin', 'editor', 'viewer'), getWorkOrderByIdHandler);
router.post('/', authorize('admin', 'editor'), createWorkOrderHandler);
router.patch('/:id', authorize('admin', 'editor'), updateWorkOrderByIdHandler);
router.delete('/:id', authorize('admin'), deleteWorkOrderByIdHandler);

export default router;

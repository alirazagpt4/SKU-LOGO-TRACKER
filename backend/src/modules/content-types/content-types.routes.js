import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import {
    createContentTypeHandler,
    listContentTypesHandler,
    updateContentTypeHandler,
} from './content-types.controller.js';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'editor', 'viewer'), listContentTypesHandler);
router.post('/', authorize('admin'), createContentTypeHandler);
router.patch('/:id', authorize('admin'), updateContentTypeHandler);

export default router;
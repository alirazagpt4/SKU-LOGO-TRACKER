import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import {
    createAgencyHandler,
    deleteAgencyHandler,
    getAgencyByIdHandler,
    listAgenciesHandler,
    updateAgencyHandler,
} from './agencies.controller.js';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'editor', 'viewer'), listAgenciesHandler);
router.get('/:id', authorize('admin', 'editor', 'viewer'), getAgencyByIdHandler);
router.post('/', authorize('admin'), createAgencyHandler);
router.patch('/:id', authorize('admin'), updateAgencyHandler);
router.delete('/:id', authorize('admin'), deleteAgencyHandler);

export default router;
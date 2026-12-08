import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { listTrackerHandler } from './social-media-tracker.controller.js';

const router = Router();

router.use(authenticate);
router.get('/', authorize('admin', 'editor', 'viewer'), listTrackerHandler);

export default router;

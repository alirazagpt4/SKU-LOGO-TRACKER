import { Router } from 'express';
import healthRoutes from '../modules/health/health.routes.js';
import authRoutes from '../modules/auth/auth.routes.js';
import usersRoutes from '../modules/users/users.routes.js';
import articlesRoutes from '../modules/articles/articles.routes.js';
import agenciesRoutes from '../modules/agencies/agencies.routes.js';
import contentTypesRoutes from '../modules/content-types/content-types.routes.js';
import workOrdersRoutes from '../modules/work-orders/work-orders.routes.js';
import socialMediaTrackerRoutes from '../modules/social-media-tracker/social-media-tracker.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/articles', articlesRoutes);
router.use('/agencies', agenciesRoutes);
router.use('/content-types', contentTypesRoutes);
router.use('/work-orders', workOrdersRoutes);
router.use('/social-media-tracker', socialMediaTrackerRoutes);

export default router;
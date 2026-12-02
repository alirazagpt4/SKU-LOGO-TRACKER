import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import {
    createArticleHandler,
    deleteArticleHandler,
    getArticleByIdHandler,
    listArticlesHandler,
    updateArticleHandler,
} from './articles.controller.js';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'editor', 'viewer'), listArticlesHandler);
router.get('/:id', authorize('admin', 'editor', 'viewer'), getArticleByIdHandler);
router.post('/', authorize('admin', 'editor'), createArticleHandler);
router.patch('/:id', authorize('admin', 'editor'), updateArticleHandler);
router.delete('/:id', authorize('admin'), deleteArticleHandler);

export default router;
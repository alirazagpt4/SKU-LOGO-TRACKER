import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/config/db.js';
import { createNewArticle, updateArticleById } from '../src/modules/articles/articles.service.js';
import { findArticleBySkuCode } from '../src/modules/articles/articles.repository.js';
import { findAgencyByName } from '../src/modules/agencies/agencies.repository.js';
import { createAgencyService } from '../src/modules/agencies/agencies.service.js';
import { findByEmail } from '../src/modules/users/users.repository.js';
import { createNewUser } from '../src/modules/users/users.service.js';
import { findContentTypeByKey } from '../src/modules/content-types/content-types.repository.js';
import { createNewContentType, updateContentTypeById } from '../src/modules/content-types/content-types.service.js';
import { findWorkOrderByCode } from '../src/modules/work-orders/work-orders.repository.js';
import { createNewWorkOrder } from '../src/modules/work-orders/work-orders.service.js';
import { addSocialItemToWorkOrder, updateSocialItemById } from '../src/modules/social-items/social-items.service.js';
import { addShootItemToWorkOrder, updateShootItemById } from '../src/modules/shoot-items/shoot-items.service.js';

async function ensureAdmin() {
    const email = 'admin@skulogo.local';
    const passwordHash = await bcrypt.hash('Admin@12345', 10);

    return prisma.user.upsert({
        where: { email },
        update: { active: true, role: 'admin' },
        create: { email, passwordHash, name: 'System Admin', role: 'admin', active: true },
        select: { id: true, email: true, name: true, role: true, active: true, agencyId: true },
    });
}

async function ensureUser({ email, password, name, role, agencyId = null }) {
    const existing = await findByEmail(email);
    if (existing) {
        return prisma.user.findUnique({ where: { email } });
    }
    return createNewUser({ email, password, name, role, agencyId });
}

async function ensureAgency(name) {
    const existing = await findAgencyByName(name);
    if (existing) return existing;
    return createAgencyService({ name, active: true });
}

async function ensureContentType({ key, label, sortOrder, description, allowLiveLink, actorId }) {
    const existing = await findContentTypeByKey(key);
    if (existing) return existing;
    return createNewContentType({ key, label, sortOrder, description, allowLiveLink }, { id: actorId });
}

async function ensureArticle({ skuCode, name, vendor }) {
    const existing = await findArticleBySkuCode(skuCode);
    if (existing) return existing;
    return createNewArticle({ skuCode, name, vendor }, null);
}

async function ensureWorkOrder({ workOrderCode, category, articleId, agencyId, qaStatus, actor }) {
    const existing = await findWorkOrderByCode(workOrderCode);
    if (existing) return existing;
    return createNewWorkOrder({ workOrderCode, category, articleId, agencyId, qaStatus }, actor);
}

async function main() {
    const admin = await ensureAdmin();
    console.log('Seeded admin:', admin.email);

    const editor = await ensureUser({
        email: 'editor@skulogo.local',
        password: 'Editor@12345',
        name: 'Taylor Editor',
        role: 'editor',
    });
    console.log('Seeded editor:', editor.email);

    const agencyAlpha = await ensureAgency('Creative Pixel Agency');
    const agencyBeta = await ensureAgency('BrightWave Media');
    console.log('Seeded agencies:', agencyAlpha.name, agencyBeta.name);

    const alphaUser = await ensureUser({
        email: 'alpha.viewer@skulogo.local',
        password: 'Agency@12345',
        name: 'Alpha Agency Viewer',
        role: 'viewer',
        agencyId: agencyAlpha.id,
    });
    const betaUser = await ensureUser({
        email: 'beta.viewer@skulogo.local',
        password: 'Agency@12345',
        name: 'Beta Agency Viewer',
        role: 'viewer',
        agencyId: agencyBeta.id,
    });
    console.log('Seeded agency users:', alphaUser.email, betaUser.email);

    const contentTypes = {};
    const contentTypeDefs = [
        { key: 'instagram_post', label: 'Instagram Post', sortOrder: 1 },
        { key: 'instagram_reel', label: 'Instagram Reel', sortOrder: 2 },
        { key: 'facebook_post', label: 'Facebook Post', sortOrder: 3 },
        { key: 'tiktok_video', label: 'TikTok Video', sortOrder: 4 },
        {
            key: 'reel',
            label: 'Reel',
            sortOrder: 5,
            description: 'Short-form vertical video posted to the article’s social channels.',
        },
        {
            key: 'shoot',
            label: 'Shoot',
            sortOrder: 6,
            description: 'Production photo/video delivery. No social publishing link.',
            allowLiveLink: false,
        },
        {
            key: 'story',
            label: 'Story',
            sortOrder: 7,
            description: '24-hour story post to the article’s social channels.',
        },
    ];
    for (const def of contentTypeDefs) {
        contentTypes[def.key] = await ensureContentType({ ...def, actorId: admin.id });
    }
    if (contentTypes.shoot.allowLiveLink !== false) {
        contentTypes.shoot = await updateContentTypeById(contentTypes.shoot.id, { allowLiveLink: false });
    }
    console.log('Seeded content types:', Object.keys(contentTypes).join(', '));

    const articleDefs = [
        { skuCode: 'SKU-1001', name: 'Classic Cotton Tee', vendor: 'Northfield Apparel', steps: [] },
        { skuCode: 'SKU-1002', name: 'Slim Fit Denim Jacket', vendor: 'Northfield Apparel', steps: ['step1SampleReceived'] },
        { skuCode: 'SKU-1003', name: 'Everyday Canvas Tote', vendor: 'Harbor & Co', steps: ['step1SampleReceived'] },
        { skuCode: 'SKU-1004', name: 'Merino Wool Scarf', vendor: 'Harbor & Co', steps: ['step1SampleReceived'] },
        {
            skuCode: 'SKU-1005',
            name: 'Insulated Travel Mug',
            vendor: 'Summit Outdoor',
            steps: ['step1SampleReceived', 'step4SampleReturned'],
        },
        {
            skuCode: 'SKU-1006',
            name: 'Leather Crossbody Bag',
            vendor: 'Summit Outdoor',
            steps: ['step1SampleReceived', 'step4SampleReturned', 'step5ProductionReceived'],
        },
        {
            skuCode: 'SKU-1007',
            name: 'Ceramic Pour-Over Set',
            vendor: 'Harbor & Co',
            steps: [
                'step1SampleReceived',
                'step4SampleReturned',
                'step5ProductionReceived',
                'step6LiveOnShopify',
            ],
        },
        {
            skuCode: 'SKU-1008',
            name: 'Recycled Wool Throw Blanket',
            vendor: 'Northfield Apparel',
            steps: [
                'step1SampleReceived',
                'step4SampleReturned',
                'step5ProductionReceived',
                'step6LiveOnShopify',
            ],
        },
    ];

    const articles = {};
    for (const def of articleDefs) {
        let article = await ensureArticle(def);
        for (const flag of def.steps) {
            if (!article[flag]) {
                article = await updateArticleById(article.id, { [flag]: true }, admin.id);
            }
        }
        articles[def.skuCode] = article;
    }
    console.log('Seeded articles:', Object.keys(articles).join(', '));

    const adminActor = { id: admin.id, role: 'admin', agencyId: null };

    // Web Shoot work orders: one multi-article type (gated on Step 1), with
    // "Web Shoot" and "AI Shoot" as selectable content types per article —
    // same shape as Social Media, matching SKU_Tracker.html.
    const shootWorkOrderDefs = [
        {
            workOrderCode: 'WO-DEMO01',
            skuCode: 'SKU-1003',
            agencyId: agencyAlpha.id,
            items: [{ shootType: 'web_shoot', size: 'Standard', qaStatus: 'approved' }],
        },
        {
            workOrderCode: 'WO-DEMO02',
            skuCode: 'SKU-1004',
            agencyId: agencyAlpha.id,
            items: [{ shootType: 'web_shoot', size: 'Standard', qaStatus: 'approved' }],
        },
        {
            workOrderCode: 'WO-DEMO03',
            skuCode: 'SKU-1004',
            agencyId: agencyBeta.id,
            items: [{ shootType: 'ai_shoot', size: 'Standard', qaStatus: 'approved' }],
        },
        {
            workOrderCode: 'WO-DEMO04',
            skuCode: 'SKU-1005',
            agencyId: agencyBeta.id,
            items: [{ shootType: 'ai_shoot', size: 'Standard', qaStatus: 'pending' }],
        },
        {
            workOrderCode: 'WO-DEMO05',
            skuCode: 'SKU-1006',
            agencyId: agencyAlpha.id,
            items: [
                {
                    shootType: 'web_shoot',
                    size: 'Standard',
                    qaStatus: 'rejected',
                    qaNote: 'Lighting was too dark, please reshoot.',
                },
            ],
        },
        {
            workOrderCode: 'WO-DEMO08',
            skuCode: 'SKU-1007',
            agencyId: agencyBeta.id,
            items: [
                { shootType: 'web_shoot', size: 'Standard', qaStatus: 'approved' },
                { shootType: 'ai_shoot', size: 'Standard', qaStatus: 'approved' },
            ],
        },
        {
            workOrderCode: 'WO-DEMO10',
            skuCode: 'SKU-1008',
            agencyId: agencyAlpha.id,
            items: [
                { shootType: 'web_shoot', size: 'Standard', qaStatus: 'approved' },
                { shootType: 'ai_shoot', size: 'Standard', qaStatus: 'approved' },
            ],
        },
    ];

    const socialWorkOrderDefs = [
        { workOrderCode: 'WO-DEMO06', skuCode: 'SKU-1007', agencyId: agencyBeta.id, qaStatus: 'approved' },
        { workOrderCode: 'WO-DEMO07', skuCode: 'SKU-1008', agencyId: agencyAlpha.id, qaStatus: 'pending' },
    ];

    const workOrders = {};

    for (const def of shootWorkOrderDefs) {
        const article = articles[def.skuCode];
        const wo = await ensureWorkOrder({
            workOrderCode: def.workOrderCode,
            category: 'web_shoot',
            articleId: article.id,
            agencyId: def.agencyId,
            actor: adminActor,
        });
        workOrders[def.workOrderCode] = wo;

        for (const itemDef of def.items) {
            const existingItems = await prisma.shootWorkOrderItem.findMany({
                where: { workOrderId: wo.id, articleId: article.id, shootType: itemDef.shootType },
            });
            if (existingItems.length > 0) continue;

            const created = await addShootItemToWorkOrder(
                wo.id,
                { articleId: article.id, shootType: itemDef.shootType, size: itemDef.size },
                adminActor,
            );

            if (itemDef.qaStatus === 'rejected') {
                await updateShootItemById(
                    created.id,
                    { qaStatus: 'rejected', qaNote: itemDef.qaNote },
                    adminActor,
                );
            } else if (itemDef.qaStatus !== 'pending') {
                await updateShootItemById(created.id, { qaStatus: itemDef.qaStatus }, adminActor);
            }
        }
    }

    for (const def of socialWorkOrderDefs) {
        const article = articles[def.skuCode];
        workOrders[def.workOrderCode] = await ensureWorkOrder({
            workOrderCode: def.workOrderCode,
            category: 'social_media',
            articleId: article.id,
            agencyId: def.agencyId,
            qaStatus: def.qaStatus,
            actor: adminActor,
        });
    }

    console.log('Seeded work orders:', Object.keys(workOrders).join(', '));

    // Safety net: force an overallStatus resync for every seeded article in case any
    // step flag was set outside articles.service.updateArticleById.
    for (const skuCode of Object.keys(articles)) {
        articles[skuCode] = await updateArticleById(articles[skuCode].id, {}, admin.id);
    }

    const socialItemDefs = [
        {
            workOrderCode: 'WO-DEMO06',
            skuCode: 'SKU-1007',
            contentTypeKey: 'instagram_post',
            size: 'Standard',
            color: 'Terracotta',
            price: 1500,
            postLink: 'https://instagram.com/p/demo-ceramic-pour-over',
            qaStatus: 'approved',
        },
        {
            workOrderCode: 'WO-DEMO06',
            skuCode: 'SKU-1007',
            contentTypeKey: 'instagram_reel',
            size: 'Standard',
            color: 'Terracotta',
            price: 2500,
            postLink: null,
            qaStatus: 'pending',
        },
        {
            workOrderCode: 'WO-DEMO07',
            skuCode: 'SKU-1008',
            contentTypeKey: 'facebook_post',
            size: 'Queen',
            color: 'Charcoal Grey',
            price: 1200,
            postLink: null,
            qaStatus: 'rejected',
            qaNote: 'Image quality is too low, please reshoot and resubmit.',
        },
        {
            workOrderCode: 'WO-DEMO07',
            skuCode: 'SKU-1008',
            contentTypeKey: 'tiktok_video',
            size: 'Queen',
            color: 'Charcoal Grey',
            price: 3000,
            postLink: null,
            qaStatus: 'pending',
        },
        // Social Media Tracker demo data: covers all five tracker statuses.
        // SKU-1007's Reel: Live (approved + link). Shoot: Approved (no live, by design).
        // Story: Rejected (with reason). SKU-1008's Shoot: Needs QA. Its Reel/Story are
        // intentionally left unseeded to demonstrate the "Pending" (not started) status.
        {
            workOrderCode: 'WO-DEMO06',
            skuCode: 'SKU-1007',
            contentTypeKey: 'reel',
            size: 'Standard',
            color: 'Terracotta',
            price: 1800,
            qaStatus: 'approved',
            markLivePostLink: 'https://instagram.com/reel/demo-ceramic-pour-over',
        },
        {
            workOrderCode: 'WO-DEMO06',
            skuCode: 'SKU-1007',
            contentTypeKey: 'shoot',
            size: 'Standard',
            color: 'Terracotta',
            price: 1600,
            qaStatus: 'approved',
        },
        {
            workOrderCode: 'WO-DEMO06',
            skuCode: 'SKU-1007',
            contentTypeKey: 'story',
            size: 'Standard',
            color: 'Terracotta',
            price: 900,
            qaStatus: 'rejected',
            qaNote: 'Story frames are blurry, please reshoot.',
        },
        {
            workOrderCode: 'WO-DEMO07',
            skuCode: 'SKU-1008',
            contentTypeKey: 'shoot',
            size: 'Queen',
            color: 'Charcoal Grey',
            price: 1100,
            qaStatus: 'pending',
        },
    ];

    for (const def of socialItemDefs) {
        const workOrder = workOrders[def.workOrderCode];
        const article = articles[def.skuCode];
        const contentType = contentTypes[def.contentTypeKey];

        const existingItems = await prisma.socialWorkOrderItem.findMany({
            where: { workOrderId: workOrder.id, articleId: article.id, contentTypeId: contentType.id },
        });
        if (existingItems.length > 0) continue;

        const created = await addSocialItemToWorkOrder(
            workOrder.id,
            {
                articleId: article.id,
                contentTypeId: contentType.id,
                size: def.size,
                color: def.color ?? null,
                price: def.price ?? null,
                postLink: def.postLink ?? null,
            },
            adminActor,
        );

        if (def.qaStatus !== 'pending') {
            const payload = { qaStatus: def.qaStatus };
            if (def.qaStatus === 'rejected' && def.qaNote) payload.qaNote = def.qaNote;
            await updateSocialItemById(created.id, payload, adminActor);
        }

        if (def.markLivePostLink) {
            await updateSocialItemById(
                created.id,
                { postLink: def.markLivePostLink, liveAt: new Date().toISOString() },
                adminActor,
            );
        }
    }
    console.log('Seeded social work order items for WO-DEMO06 and WO-DEMO07');

    console.log('\nDemo data ready. Login as:');
    console.log('  admin@skulogo.local / Admin@12345 (admin)');
    console.log('  editor@skulogo.local / Editor@12345 (editor, internal)');
    console.log('  alpha.viewer@skulogo.local / Agency@12345 (viewer, Creative Pixel Agency)');
    console.log('  beta.viewer@skulogo.local / Agency@12345 (viewer, BrightWave Media)');
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

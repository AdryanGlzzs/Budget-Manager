import 'dotenv/config'
import express from 'express'
import { routes } from './routes/routes'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { startRecurringTransactionScheduler } from './services/RecurringTransactionScheduler'
import { startEmailNotificationScheduler } from './services/EmailNotificationService'
import { startPrivacyDataRetentionScheduler } from './services/PrivacyDataLifecycle'

const app = express()

app.use(cors({
    origin: "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
}));

app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))
app.use(cookieParser())
app.use(routes)

const PORT = 3000;

startRecurringTransactionScheduler();
startEmailNotificationScheduler();
startPrivacyDataRetentionScheduler();

app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});

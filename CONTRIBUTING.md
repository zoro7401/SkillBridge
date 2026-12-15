# Contributing to SkillBridge

Thank you for contributing to **SkillBridge**!

## Development Workflow
1. Fork or branch from `main`: `git checkout -b feat/your-feature`
2. Install dependencies from the root: `npm run install:all`
3. Run both frontend and backend locally: `npm run dev`
4. Keep commits focused and descriptive.
5. Open a Pull Request describing your changes and how you tested them.

## Code Conventions
- **Backend:** ES Modules (`"type": "module"`), Express route -> controller -> Supabase/service separation.
- **Frontend:** Functional React components, Tailwind CSS, and modular API services in `frontend/src/services/`.
- **Environment Files:** Never commit `.env` files with real secrets; update `backend/.env.example` if you add new required variables.

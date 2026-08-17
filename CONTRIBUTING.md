# Contributing to PROSync

Thank you for your interest in contributing to PROSync! This document provides guidelines and best practices for contributing.

## 📋 Code of Conduct

- Be respectful and professional
- Provide constructive feedback
- Focus on the issue, not the person

---

## 🚀 Getting Started

### 1. Fork and Clone
```bash
git clone https://github.com/your-username/prosync.git
cd prosync
```

### 2. Install Dependencies
```bash
cd pro-sync-backend-main && npm install
cd ../step-track-main && npm install
```

### 3. Create a Branch
```bash
git checkout -b feature/your-feature-name
```

---

## 📝 Commit Message Guidelines

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

[optional body]
[optional footer]
```

### Types
| Type | Description |
|------|-------------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `style` | Formatting, no code change |
| `refactor` | Code restructure, no feature change |
| `perf` | Performance improvement |
| `test` | Adding tests |
| `chore` | Maintenance tasks |

### Examples
```
feat(auth): add two-factor authentication
fix(leave): correct balance calculation for half-days
docs(readme): update installation instructions
```

---

## 🌿 Branch Naming

| Pattern | Use Case |
|---------|----------|
| `feature/description` | New features |
| `fix/description` | Bug fixes |
| `hotfix/description` | Urgent production fixes |
| `docs/description` | Documentation updates |

---

## ✅ Pull Request Process

1. **Update documentation** if you've changed functionality
2. **Test your changes** locally before submitting
3. **Fill out the PR template** completely
4. **Request review** from at least one team member
5. **Address feedback** promptly

---

## 🧪 Testing

### Backend
```bash
cd pro-sync-backend-main
npm run build  # Ensure TypeScript compiles
```

### Frontend
```bash
cd step-track-main
npm run build  # Ensure Next.js builds
```

---

## 📋 Code Style

- **TypeScript/JavaScript**: Follow ESLint rules
- **Indentation**: 2 spaces
- **Strings**: Use single quotes
- **Semicolons**: Required

---

## 🆘 Need Help?

- Check existing issues and discussions
- Ask in team chat
- Contact the maintainers

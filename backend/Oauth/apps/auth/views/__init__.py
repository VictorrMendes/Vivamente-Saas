"""Endpoints de autenticação e de contas.

    session             login, logout, renovar sessão, quem sou eu, revogar tokens
    email_verification  confirmar o e-mail
    password            recuperar a senha
    users               gestão de contas (ADMIN)
    cookies             o cookie de refresh
"""
from .email_verification import EmailResendView, EmailVerifyView
from .password import PasswordForgotView, PasswordResetView
from .session import LoginVerifyView, LoginView, LogoutView, MeView, RefreshView, TokenRevokeView
from .users import RegisterView, RoleListView, UserDetailView, UserListView, UserRoleUpdateView

__all__ = [
    "EmailResendView",
    "EmailVerifyView",
    "LoginVerifyView",
    "LoginView",
    "LogoutView",
    "MeView",
    "PasswordForgotView",
    "PasswordResetView",
    "RefreshView",
    "RegisterView",
    "RoleListView",
    "TokenRevokeView",
    "UserDetailView",
    "UserListView",
    "UserRoleUpdateView",
]
